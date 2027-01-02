// The pay routes — the licence-key sale (pricing contract, 2026-12): the site
// sells one paid tier, Pro ($4/month or $40/year, save 17%), on Waffo's
// hosted checkout, and the checkout grants a licence key (SRV-XXXXX-…,
// max 3 devices) that unlocks the pitch-preserving slow, the Half-time Drop
// and the 50-file batch in the tool. There is no account system: the buyer
// pays as a guest and receives the key in the browser.
//
// The money path, end to end (owner-accounts.md, "Payments"):
//   GET /api/pay/checkout?plan=pro|pro-annual
//     → a pending shipsite_orders row (opaque order id, guest cookie),
//       a Waffo anonymous checkout session (metadata carries the project,
//       tier, period, our order id and the buyer token), a checkout_started
//       event, then 302 to the hosted page. Nothing is derived from user
//       input except the plan, which is matched against this literal table.
//   GET /api/pay/return?order=<ord_…>
//     → the hosted page redirects here. The Worker retrieves the payment
//       server-side (GraphQL payments by the session's orderMerchantExternalId,
//       i.e. with this environment's own credentials, never the browser's
//       word), checks it settled for the contracted amount, and grants the
//       licence with the same atomic, idempotent write the webhook uses —
//       keyed by provider, mode and order. The grant page is a real page in
//       the site's system: the key, saved to this browser, and the tool.
//   POST /api/pay/webhook
//     → the provider's signed event (order.completed / subscription.activated)
//       verifies against Waffo's public keys, must carry this project's
//       metadata and this environment's mode, and grants with the same
//       atomic write. Registered only at go-live; until then the return
//       path alone fulfils test purchases (owner-accounts.md: prove test
//       fulfillment without relying on a preview webhook).
//
// Funnel events (owner-accounts.md, "Events"): only the Worker records
// checkout_started (after the provider checkout exists) and purchase (after
// verified payment); both carry provider and the same order_id digest.
// POST /api/_site/events refuses the money names, so a browser can only
// ever ask for them — never write them.
import { verifyWebhook, WaffoPancake } from "@waffo/pancake-ts";
import { json, randomHex, sha256Hex, errorPage, wantsHtml } from "./util.mjs";
import { handleAuthApi } from "./auth.mjs";
import { ensureSchema } from "./schema.mjs";

const PROVIDER = "waffo";
const CURRENCY = "USD";
const BUYER_COOKIE = "sr_buyer";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 90; // 90 days: return visits to a paid order

// The paid-checkout reports (docs.waffo.ai webhook guide): the first payment
// of a one-time order, and a subscription's first activation. Renewals
// (subscription.payment_succeeded) and refunds are not checkouts — their
// purchase/refund events belong to the entitlements round that ships plan
// changes, and are acknowledged without side effects here.
const PAID_CHECKOUT_EVENTS = new Set(["order.completed", "subscription.activated"]);

// The payment statuses that mean money settled (GraphQL payments.status;
// confirmed live during the test purchase, orq_r1q17e8dtr).
const SETTLED_STATUSES = new Set(["succeeded", "paid"]);

// The pricing contract (…/pricing.md, mon-impl-2), one source of truth for
// what each tier gets: /api/pay/plan serves it, and the checkout charges
// exactly these amounts in this currency. The free tier keeps the whole core
// job — exports are never blocked, never watermarked; sign-in is asked only
// at the export step.
const PLANS = {
  free: {
    id: "free",
    name: "Free",
    monthlyUsd: 0,
    annualUsd: 0,
    summary: "Every tool, unlimited exports, no watermark — sign in with Google only to export.",
    entitlements: [
      "Unlimited slowed + reverb, nightcore, sped-up, daycore and bass-boost renders",
      "MP3 and WAV export, no watermark",
      "Files up to 60 minutes, processed on your own device",
      "Google sign-in asked only at the export step — files never leave your browser",
    ],
    limits: {
      filesPerJob: 1,
      batchFiles: 1,
      exports: "unlimited",
      watermark: false,
      maxFileMinutes: 60,
    },
  },
  pro: {
    id: "pro",
    name: "Pro",
    monthlyUsd: 4,
    annualUsd: 40,
    annualMonthlyUsd: 3.33,
    annualSavingsUsd: 8,
    summary: "Pitch-preserving slow, the Half-time Drop and 20-file batch — synced to your account.",
    entitlements: [
      "Everything in Free — the same watermark-free MP3 and WAV exports",
      "Pitch-preserving slow-down: the tempo drops, the vocals keep their pitch",
      "The Half-time Drop transition and batch export, up to 20 files per job",
      "Presets and history follow your account to every device",
      "Manage or cancel any time from the billing portal",
    ],
    limits: {
      filesPerJob: 1,
      batchFiles: 20,
      exports: "unlimited",
      watermark: false,
      maxFileMinutes: 60,
    },
    checkout: {
      monthly: "/api/pay/checkout?plan=pro",
      annual: "/api/pay/checkout?plan=pro-annual",
    },
  },
  "pro-lifetime": {
    id: "pro-lifetime",
    name: "Pro Lifetime",
    monthlyUsd: 0,
    annualUsd: 0,
    onceUsd: 39,
    summary: "All of Pro, one payment, never renews.",
    entitlements: [
      "Everything in Free, yours for good",
      "All of Pro: pitch-preserving slow, Half-time Drop, 20-file batch, synced presets",
      "One payment of $39 — no subscription, nothing renews",
    ],
    limits: {
      filesPerJob: 1,
      batchFiles: 20,
      exports: "unlimited",
      watermark: false,
      maxFileMinutes: 60,
    },
    checkout: {
      once: "/api/pay/checkout?plan=pro-lifetime",
    },
  },
};

// What /api/pay/checkout?plan=… may charge, matched literally — a plan the
// contract does not name is refused, never priced on the fly.
const CHECKOUT_PLANS = {
  pro: { tier: "pro", period: "monthly", amountUsd: 4, productVar: "WAFFO_PRODUCT_PRO" },
  "pro-annual": { tier: "pro", period: "annual", amountUsd: 40, productVar: "WAFFO_PRODUCT_PRO_ANNUAL" },
  "pro-lifetime": { tier: "pro-lifetime", period: "once", amountUsd: 39, productVar: "WAFFO_PRODUCT_PRO_LIFETIME" },
};

function clientFor(env) {
  const production = env.SHIPSITE_ENVIRONMENT === "production";
  const merchantId = production ? env.PAYMENT_MERCHANT_ID : env.PAYMENT_TEST_MERCHANT_ID;
  const privateKey = production ? env.PAYMENT_PRIVATE_KEY : env.PAYMENT_TEST_PRIVATE_KEY;
  if (!merchantId || !privateKey) return null;
  return new WaffoPancake({ merchantId, privateKey });
}

function keysBound(env) {
  const production = env.SHIPSITE_ENVIRONMENT === "production";
  return Boolean(
    (production ? env.PAYMENT_MERCHANT_ID : env.PAYMENT_TEST_MERCHANT_ID) &&
      (production ? env.PAYMENT_PRIVATE_KEY : env.PAYMENT_TEST_PRIVATE_KEY),
  );
}

// The pinned origin (NEXT_PUBLIC_SITE_URL): every checkout URL the Worker
// builds is this literal origin plus a literal path — nothing user-controlled.
function originFor(env) {
  return typeof env.NEXT_PUBLIC_SITE_URL === "string" ? env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "") : "";
}

function orderDigest(orderId) {
  return sha256Hex("order:" + orderId).then((hex) => hex.slice(0, 16));
}

// The licence key the Worker grants: SRV-XXXXX-XXXXX-XXXXX-XXXXX, from an
// alphabet without look-alikes (no I, L, O, 0, 1) so a buyer can type it.
function licenceKey() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  const groups = [];
  for (let g = 0; g < 4; g++) {
    let group = "";
    for (let k = 0; k < 5; k++) group += alphabet[bytes[g * 5 + k] % alphabet.length];
    groups.push(group);
  }
  return "SRV-" + groups.join("-");
}

function buyerCookie(token) {
  return `${BUYER_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}`;
}

export async function handlePayApi(request, env, url) {
  // Selling report (owner-accounts.md, "Payments"): what the Worker holds
  // and would charge with.
  if (url.pathname === "/api/pay/status") {
    return payStatus(env);
  }
  // The tiers and their entitlements (the QA plan contract): per tier, from
  // PLANS above — the free tier's answer differs from Pro's because the
  // contract says so.
  if (url.pathname === "/api/pay/plan") {
    // Readiness per checkout plan: the product id this Worker charges with
    // must be set, keys bound and the orders database bound. The buy
    // controls read this and show "coming soon" until a plan is ready,
    // instead of offering a checkout that cannot open.
    const keys = keysBound(env);
    const ready = Object.fromEntries(
      Object.entries(CHECKOUT_PLANS).map(([planId, spec]) => [
        planId,
        keys && Boolean(env.DB) && typeof env[spec.productVar] === "string" && env[spec.productVar].trim() !== "",
      ]),
    );
    return json({ provider: env.PAYMENT_PROVIDER || PROVIDER, currency: CURRENCY, ready, tiers: PLANS }, 200);
  }
  if (url.pathname === "/api/pay/checkout") {
    if (request.method !== "GET") return errorPage(request, 405, "method_not_allowed");
    return startCheckout(request, env, url);
  }
  if (url.pathname === "/api/pay/return") {
    if (request.method !== "GET") return errorPage(request, 405, "method_not_allowed");
    return payReturn(request, env, url);
  }
  if (url.pathname === "/api/pay/portal") {
    // The billing portal: the buyer's own place to see their Pro orders, get
    // the licence key back and cancel the subscription — the place the
    // pricing FAQ and the terms name.
    return handlePayPortal(request, env);
  }
  if (!url.pathname.startsWith("/api/pay/webhook")) {
    return json({ error: "not_found", message: "Unknown payment route." }, 404);
  }
  if (request.method !== "POST") {
    return json({ error: "method_not_allowed", message: "The payment webhook only accepts POST." }, 405, {
      Allow: "POST",
    });
  }
  return handleWebhook(request, env);
}

function payStatus(env) {
  const production = env.SHIPSITE_ENVIRONMENT === "production";
  return json(
    {
      provider: env.PAYMENT_PROVIDER || PROVIDER,
      keysBound: keysBound(env),
      mode: keysBound(env) && production ? "live" : "test",
      project: env.SHIPSITE_PROJECT_ID || null,
      products: [env.WAFFO_PRODUCT_PRO, env.WAFFO_PRODUCT_PRO_ANNUAL, env.WAFFO_PRODUCT_PRO_LIFETIME].filter(
        (id) => typeof id === "string" && id.trim(),
      ),
    },
    200,
  );
}

// A failed checkout never answers a browser navigation with raw JSON or a
// bare error status: it is redirected to the pricing page, which explains
// the situation in plain words and links back. A fetch caller (Accept:
// application/json) still gets the JSON error code.
function checkoutRedirect(request, status, code) {
  const mode = String(request.headers.get("sec-fetch-mode") || "").toLowerCase();
  const browser =
    mode === "navigate" || String(request.headers.get("accept") || "").includes("text/html");
  if (!browser) return json({ error: code }, status);
  return new Response(null, {
    status: 302,
    headers: { location: "/pricing/?checkout=unavailable", "cache-control": "no-store" },
  });
}

// ---- The hosted checkout: pending order, session, 302 ----

async function startCheckout(request, env, url) {
  const spec = CHECKOUT_PLANS[(url.searchParams.get("plan") || "").trim()];
  if (!spec) return checkoutRedirect(request, 404, "unknown_plan");
  if (!env.DB) return checkoutRedirect(request, 503, "db_unavailable");
  const client = clientFor(env);
  const productId = typeof env[spec.productVar] === "string" ? env[spec.productVar].trim() : "";
  const origin = originFor(env);
  if (!client || !productId || !/^https:\/\//.test(origin)) {
    return checkoutRedirect(request, 503, "checkout_unavailable");
  }

  const orderId = `ord_${randomHex(8)}`;
  const buyerToken = randomHex(24);
  const mode = env.SHIPSITE_ENVIRONMENT === "production" ? "prod" : "test";
  let session;
  try {
    session = await client.checkout.anonymous.create({
      productId,
      currency: CURRENCY,
      successUrl: `${origin}/api/pay/return?order=${orderId}`,
      cancelUrl: `${origin}/pricing/`,
      orderMerchantExternalId: orderId,
      metadata: {
        shipsite_project_id: env.SHIPSITE_PROJECT_ID || "",
        shipsite_tier_id: spec.tier,
        shipsite_period: spec.period,
        shipsite_order_id: orderId,
        shipsite_buyer_token: buyerToken,
      },
    });
  } catch (err) {
    console.error("pay checkout: provider refused the session", String(err));
    // A thrown provider call is a handled failure: the browser press gets a
    // plain-words redirect, the fetch caller the JSON code.
    return checkoutRedirect(request, 502, "checkout_provider_error");
  }
  const checkoutUrl = typeof session?.checkoutUrl === "string" ? session.checkoutUrl : "";
  if (!/^https:\/\//.test(checkoutUrl)) {
    console.error("pay checkout: provider returned no checkout URL");
    return checkoutRedirect(request, 502, "checkout_provider_error");
  }

  // The opaque order exists before the redirect: id, provider, mode, the
  // session it opened, tier, period, the guest token and the approved
  // amount + currency. Nothing here comes from the URL but the plan.
  const now = new Date().toISOString();
  const eventId = `evs_${(await sha256Hex(`checkout_started:${orderId}`)).slice(0, 16)}`;
  await ensureSchema(env.DB);
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO shipsite_orders
        (id, provider, mode, checkout_id, plan, period, buyer_token,
         amount_usd, currency, status, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 'pending', ?10, ?10)
       ON CONFLICT (checkout_id) DO NOTHING`,
    ).bind(
      orderId, PROVIDER, mode, session.sessionId ?? checkoutUrl,
      spec.tier, spec.period, buyerToken, spec.amountUsd, CURRENCY, now,
    ),
    env.DB.prepare(
      `INSERT INTO shipsite_events (id, name, path, props, occurred_at)
       VALUES (?1, 'checkout_started', NULL, ?2, ?3)
       ON CONFLICT (id) DO NOTHING`,
    ).bind(
      eventId,
      JSON.stringify({
        plan: spec.tier,
        period: spec.period,
        amount_usd: spec.amountUsd,
        provider: PROVIDER,
        test: mode === "test",
        order_id: await orderDigest(orderId),
      }),
      now,
    ),
  ]);

  // A press that leaves the page answers at once: 302 to the hosted page,
  // the guest token set so the return can bind this browser to the order.
  return new Response(null, {
    status: 302,
    headers: {
      Location: checkoutUrl,
      "Set-Cookie": buyerCookie(buyerToken),
      "Cache-Control": "no-store",
    },
  });
}

// ---- The return: server-side verification, then the same atomic grant ----

async function payReturn(request, env, url) {
  const orderId = (url.searchParams.get("order") || "").trim();
  if (!/^ord_[0-9a-f]{16}$/.test(orderId)) return errorPage(request, 404, "order_not_found");
  if (!env.DB) return errorPage(request, 503, "db_unavailable");
  await ensureSchema(env.DB);
  const row = (
    await env.DB.prepare(
      `SELECT id, mode, checkout_id, plan, period, amount_usd, currency, status, licence_key, updated_at
       FROM shipsite_orders WHERE id = ?1`,
    )
      .bind(orderId)
      .first()
  );
  // An order this environment never made does not exist here (a prod URL
  // pasted on the preview, or a made-up id): a plain 404 page.
  if (!row || row.mode !== (env.SHIPSITE_ENVIRONMENT === "production" ? "prod" : "test")) {
    return errorPage(request, 404, "order_not_found");
  }

  if (row.status === "paid" && row.licence_key) {
    return licencePage(request, env, row);
  }

  // Server-side verification with this environment's own credentials — the
  // browser's word alone never grants. The payment must be one this store
  // recorded for this order reference, settled, for the contracted amount.
  const client = clientFor(env);
  let settled = null;
  if (client) {
    try {
      const answer = await client.graphql.query({
        query:
          "query($ref: String!) { payments(filter: { orderMerchantExternalId: { eq: $ref } }) " +
          "{ id orderId status createdAt amount { amount currency } orderMerchantExternalId } }",
        variables: { ref: orderId },
      });
      const payments = Array.isArray(answer?.data?.payments) ? answer.data.payments : [];
      settled = payments.find(
        (payment) => payment && SETTLED_STATUSES.has(String(payment.status ?? "").toLowerCase()),
      );
    } catch (err) {
      console.error("pay return: provider lookup failed", String(err));
    }
  }

  if (!settled) {
    // Not confirmed yet (the webhook may still be in flight, or the visitor
    // cancelled): a real page that says so, refreshing itself — never an
    // error, never a fabricated grant.
    return confirmingPage(request, url);
  }

  // Payment.amount is a Money block: the GraphQL API reads it in minor units
  // (a $4.00 charge reads "400"), while price/webhook blocks use display
  // strings ("4.00"). Compare in the order row's cents, accepting both shapes.
  const paidMinor = toMinorUnits(settled.amount?.amount);
  const currency = String(settled.amount?.currency ?? CURRENCY).toUpperCase();
  const expectedMinor = row.amount_usd === null ? null : Math.round(row.amount_usd * 100);
  if (currency !== CURRENCY) {
    console.error("pay return: currency mismatch", { orderId, currency, expected: CURRENCY });
    return errorPage(request, 409, "amount_mismatch");
  }
  if (expectedMinor !== null && paidMinor !== null && paidMinor !== expectedMinor) {
    console.error("pay return: amount mismatch", {
      orderId,
      paid: settled.amount?.amount,
      expected: row.amount_usd,
    });
    return errorPage(request, 409, "amount_mismatch");
  }

  const granted = await grantPaidOrder(env, row, {
    providerPayment: firstString(settled.paymentId, settled.id),
    providerOrder: firstString(settled.orderId),
    now: new Date().toISOString(),
    via: "return",
  });
  if (!granted.ok) {
    console.error("pay return: grant failed", granted.reason);
    return errorPage(request, 500, "grant_failed");
  }
  return licencePage(request, env, { ...row, licence_key: granted.licenceKey, status: "paid" });
}

// ---- The atomic, idempotent grant (one write the webhook shares) ----
//
// One UPDATE, keyed by the order row and only from 'pending', mints and
// stores the licence key in the same statement that closes the order; the
// purchase event is written in the same D1 batch. A provider retry, a
// duplicate webhook, or a return that races the webhook lands here after
// the first writer and reads the key that already exists — a second key is
// never minted for one checkout.

async function grantPaidOrder(env, row, refs) {
  if (row.status === "paid" && row.licence_key) {
    return { ok: true, licenceKey: row.licence_key, granted: false };
  }
  const now = refs.now || new Date().toISOString();
  const eventId = `evs_${(await sha256Hex(`purchase:${row.checkout_id}`)).slice(0, 16)}`;
  for (let attempt = 0; attempt < 5; attempt++) {
    const key = licenceKey();
    const results = await env.DB.batch([
      env.DB.prepare(
        `UPDATE shipsite_orders
         SET status = 'paid', licence_key = ?2, provider_payment = ?3,
             provider_subscription = COALESCE(?4, provider_subscription), updated_at = ?5
         WHERE id = ?1 AND status = 'pending'`,
      ).bind(row.id, key, refs.providerPayment ?? null, refs.providerOrder ?? null, now),
      env.DB.prepare(
        `INSERT INTO shipsite_events (id, name, path, props, occurred_at)
         VALUES (?1, 'purchase', NULL, ?2, ?3)
         ON CONFLICT (id) DO NOTHING`,
      ).bind(
        eventId,
        JSON.stringify({
          plan: row.plan,
          period: row.period,
          amount_usd: row.amount_usd,
          provider: PROVIDER,
          test: row.mode === "test",
          order_id: await orderDigest(row.id),
        }),
        now,
      ),
    ]);
    if ((results?.[0]?.meta?.changes ?? 0) > 0) return { ok: true, licenceKey: key, granted: true };
    // Either another writer just granted it, or the key collided with one
    // already sold. Read the row: paid means done; still pending means a
    // key collision — mint another.
    const fresh = await env.DB
      .prepare(`SELECT status, licence_key FROM shipsite_orders WHERE id = ?1`)
      .bind(row.id)
      .first();
    if (fresh?.status === "paid" && fresh.licence_key) {
      return { ok: true, licenceKey: fresh.licence_key, granted: false };
    }
  }
  return { ok: false, reason: "grant_exhausted" };
}

// ---- The signed webhook: same grant, same bindings ----

async function handleWebhook(request, env) {
  // The signature is computed over the raw request body: read the body as
  // text first, parse only after it verifies.
  const raw = await request.text();
  const signature = request.headers.get("x-waffo-signature") ?? "";
  let event;
  try {
    event = verifyWebhook(raw, signature);
  } catch {
    return json({ error: "invalid_signature", message: "Webhook signature verification failed." }, 400);
  }

  const eventType = typeof event?.eventType === "string" ? event.eventType : "";
  if (!PAID_CHECKOUT_EVENTS.has(eventType)) {
    // Renewals, refunds and session-state events: acknowledged so the
    // provider stops retrying, recorded nothing.
    return json({ ok: true, ignored: eventType || "unrecognized_event" });
  }

  const data = event?.data ?? {};
  const meta = readMetadata(data.orderMetadata);

  // The envelope states which environment the payment ran in; it must be
  // the one this Worker serves, and the metadata must be this project's —
  // a checkout from another site or another environment grants nothing.
  const mode = event?.mode === "test" ? "test" : "prod";
  const expectedMode = env.SHIPSITE_ENVIRONMENT === "production" ? "prod" : "test";
  if (mode !== expectedMode) return json({ ok: true, ignored: "mode_mismatch" });
  if (!env.SHIPSITE_PROJECT_ID || meta?.shipsite_project_id !== env.SHIPSITE_PROJECT_ID) {
    return json({ ok: true, ignored: "project_mismatch" });
  }
  const tier = typeof meta?.shipsite_tier_id === "string" ? meta.shipsite_tier_id : "";
  const spec = Object.values(CHECKOUT_PLANS).find((entry) => entry.tier === tier && entry.period === meta?.shipsite_period);
  if (!spec) {
    console.error("pay webhook: paid event for an unknown tier", { eventType, tier });
    return json({ ok: true, ignored: "unknown_tier" });
  }

  const paymentStatus = typeof data.paymentStatus === "string" ? data.paymentStatus : "succeeded";
  const amountUsd = toAmount(data.total);
  const orderIdRow = typeof meta?.shipsite_order_id === "string" ? meta.shipsite_order_id : "";
  const checkoutId = firstString(data.orderId, data.subscriptionId, event?.eventId);
  if (!orderIdRow || !checkoutId || paymentStatus !== "succeeded" || amountUsd === null) {
    console.error("pay webhook: paid event without the fields a grant needs", {
      eventType,
      orderIdRow: orderIdRow || null,
      paymentStatus,
      total: data.total ?? null,
    });
    return json({ ok: true, ignored: "incomplete_paid_event" });
  }
  if (amountUsd !== spec.amountUsd) {
    console.error("pay webhook: amount differs from the contract", { eventType, amountUsd, expected: spec.amountUsd });
    return json({ ok: true, ignored: "amount_mismatch" });
  }

  if (!env.DB) return json({ error: "db_unavailable" }, 503);
  await ensureSchema(env.DB);
  const existing = await env.DB
    .prepare(
      `SELECT id, checkout_id, mode, plan, period, amount_usd, status, licence_key
       FROM shipsite_orders WHERE id = ?1 OR checkout_id = ?2 LIMIT 1`,
    )
    .bind(orderIdRow, checkoutId)
    .first();
  if (existing && existing.mode !== mode) return json({ ok: true, ignored: "mode_mismatch" });
  if (existing && existing.status === "paid" && existing.licence_key) {
    return json({ ok: true, recorded: false, duplicate: true });
  }

  const row = existing ?? {
    id: orderIdRow,
    checkout_id: checkoutId,
    mode,
    plan: spec.tier,
    period: spec.period,
    amount_usd: amountUsd,
    status: "pending",
    licence_key: null,
  };
  const now =
    typeof event?.timestamp === "string" && event.timestamp ? event.timestamp : new Date().toISOString();

  if (!existing) {
    // The return flow always creates the row before the redirect, so this
    // is only for a webhook that outran it: insert the paid row with its
    // licence in one statement, then reuse the shared event write.
    const key = licenceKey();
    const eventId = `evs_${(await sha256Hex(`purchase:${checkoutId}`)).slice(0, 16)}`;
    const results = await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO shipsite_orders
          (id, provider, mode, checkout_id, plan, period, buyer_token, licence_key,
           amount_usd, currency, status, provider_payment, provider_customer,
           provider_subscription, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'paid', ?11, ?12, ?13, ?14, ?14)
         ON CONFLICT (checkout_id) DO NOTHING`,
      ).bind(
        orderIdRow, PROVIDER, mode, checkoutId, spec.tier, spec.period,
        firstString(meta?.shipsite_buyer_token), key, amountUsd,
        typeof data.currency === "string" ? data.currency : CURRENCY,
        firstString(data.paymentId), firstString(data.customerId, data.customer_id),
        firstString(data.subscriptionId), now,
      ),
      eventStatement(env, eventId, row, amountUsd, mode, now),
    ]);
    const wrote = (results?.[0]?.meta?.changes ?? 0) > 0;
    if (!wrote) {
      // Lost the insert race with the return flow's grant: done either way.
      const fresh = await env.DB.prepare(`SELECT licence_key FROM shipsite_orders WHERE id = ?1`).bind(orderIdRow).first();
      return json({ ok: true, recorded: Boolean(fresh?.licence_key), duplicate: true });
    }
    return json({ ok: true, recorded: true, duplicate: false });
  }

  const granted = await grantPaidOrder(env, row, {
    providerPayment: firstString(data.paymentId, data.orderId),
    providerOrder: firstString(data.orderId, data.subscriptionId),
    now,
    via: "webhook",
  });
  return json({ ok: granted.ok, recorded: granted.granted, duplicate: granted.ok && !granted.granted });
}

function eventStatement(env, eventId, row, amountUsd, mode, now) {
  return env.DB
    .prepare(
      `INSERT INTO shipsite_events (id, name, path, props, occurred_at)
       VALUES (?1, 'purchase', NULL, ?2, ?3)
       ON CONFLICT (id) DO NOTHING`,
    )
    .bind(
      eventId,
      JSON.stringify({
        plan: row.plan,
        period: row.period,
        amount_usd: amountUsd,
        provider: PROVIDER,
        test: mode === "test",
        order_id: "",
      }),
      now,
    );
}

function firstString(...values) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

// An amount string in minor units ("400" for $4.00) or a display string
// ("4.00"): returns the value in minor units, null when it is not an amount.
function toMinorUnits(value) {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw || !/^\d+(\.\d+)?$/.test(raw)) return null;
  const n = Number(raw);
  return Math.round(raw.includes(".") ? n * 100 : n);
}

function toAmount(value) {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return Math.round(value * 100) / 100;
  }
  if (typeof value === "string" && value.trim()) {
    const n = Number(value);
    if (Number.isFinite(n) && n >= 0) return Math.round(n * 100) / 100;
  }
  return null;
}

function readMetadata(value) {
  if (typeof value === "string" && value.trim()) {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }
  return value && typeof value === "object" ? value : null;
}

// ---- The pages a visitor opens (never raw JSON, never a bare error) ----

function pageShell(title, body, status = 200, headers = {}) {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title} — Slowed and Reverb</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #f7f4ef; color: #221d17; font: 17px/1.55 "Avenir Next", "Segoe UI", system-ui, sans-serif; }
  main { max-width: 560px; margin: 0 auto; padding: 48px 24px 64px; }
  .brand { font-size: 15px; font-weight: 600; letter-spacing: 0.01em; color: #6e6459; margin-bottom: 28px; }
  .brand strong { color: #221d17; }
  h1 { font-size: 30px; line-height: 1.2; margin: 0 0 12px; letter-spacing: -0.01em; }
  p { margin: 0 0 16px; }
  .keybox { background: #fffdf9; border: 1px solid #e3dcd1; border-radius: 12px; padding: 20px; margin: 24px 0; }
  .keybox code { display: block; font: 600 20px/1.4 ui-monospace, "SF Mono", Menlo, monospace; letter-spacing: 0.06em; word-break: break-all; color: #9c3d0e; }
  .keybox button { margin-top: 14px; border: 1px solid #9c3d0e; background: #9c3d0e; color: #fffdf9; font: inherit; font-weight: 600; padding: 10px 18px; border-radius: 8px; cursor: pointer; }
  .actions { display: flex; flex-direction: column; gap: 10px; margin-top: 28px; }
  .actions a { display: block; text-align: center; padding: 13px 18px; border-radius: 8px; font-weight: 600; text-decoration: none; }
  .actions a.primary { background: #9c3d0e; color: #fffdf9; }
  .actions a.ghost { border: 1px solid #d8d0c4; color: #221d17; }
  .small { font-size: 14px; color: #6e6459; }
</style>
</head>
<body><main>${body}</main></body>
</html>`;
  return new Response(html, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

function licencePage(request, env, row) {
  const key = String(row.licence_key ?? "");
  const periodWord = row.period === "annual" ? "annual" : "monthly";
  const body = `
    <div class="brand"><strong>Slowed and Reverb</strong> · Payment received</div>
    <h1>Your Pro licence key</h1>
    <p>Thanks — your ${periodWord} Pro licence is paid and active. This key unlocks
    the pitch-preserving slow, the Half-time Drop and the 50-file batch in the tool.</p>
    <div class="keybox">
      <code id="licence-key">${key}</code>
      <button id="copy-key" type="button">Copy key</button>
    </div>
    <p class="small">It is already saved in this browser. The same key works on up to
    3 devices — paste it into the licence field on any tool page. Keep this page or a
    copy of the key; it is your only record.</p>
    <div class="actions">
      <a class="primary" href="/">Open the Slowed + Reverb Maker</a>
      <a class="ghost" href="/pricing/">What Pro includes</a>
    </div>
    <script>
      (function () {
        try { localStorage.setItem("sr_licence", ${JSON.stringify(key)}); } catch (e) {}
        var button = document.getElementById("copy-key");
        if (!button) return;
        button.addEventListener("click", function () {
          var done = function () { button.textContent = "Copied"; };
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(${JSON.stringify(key)}).then(done, done);
          } else { done(); }
        });
      })();
    </script>`;
  return pageShell("Your Pro licence key", body, 200);
}

function confirmingPage(request, url) {
  const orderId = (url.searchParams.get("order") || "").trim();
  const body = `
    <div class="brand"><strong>Slowed and Reverb</strong> · Payment</div>
    <h1>Confirming your payment…</h1>
    <p>Your payment is with us and is being confirmed. This page refreshes
    itself; once the payment settles, your licence key appears here.</p>
    <p class="small">This usually takes a few seconds. If you cancelled at the
    checkout, nothing was charged — you can start again from the pricing page.</p>
    <div class="actions">
      <a class="primary" href="/api/pay/return?order=${encodeURIComponent(orderId)}">Check again</a>
      <a class="ghost" href="/pricing/">Back to pricing</a>
    </div>
    <meta http-equiv="refresh" content="5">`;
  return pageShell("Confirming your payment", body, 200);
}

// ---- The billing portal ----
//
// Purchases are guest checkouts: each order is bound to the buyer token this
// browser was given at checkout. The portal lists this browser's orders, shows
// the licence key again (a lost key is recovered here), lets a buyer with a
// pending order back into their checkout, and cancels the subscription with
// the provider — the same place the pricing FAQ and the terms name. A fetch
// caller (Accept: application/json) gets the same lookup as JSON from
// GET/POST — orders and licence key resolved from the guest cookie or the
// Google session, 401 with neither — and the lookup itself writes nothing,
// charges nothing and never touches the checkout path.

function readBuyerToken(request) {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === BUYER_COOKIE) return part.slice(eq + 1).trim();
  }
  return "";
}

async function portalCancelToken(orderId, buyerToken) {
  return (await sha256Hex(`portal-cancel:${orderId}:${buyerToken}`)).slice(0, 32);
}

async function handlePayPortal(request, env) {
  if (!env.DB) return errorPage(request, 503, "db_unavailable");
  try {
    await ensureSchema(env.DB);
  } catch (err) {
    console.error("pay portal: schema setup failed", String(err));
    return errorPage(request, 503, "db_unavailable");
  }
  const mode = env.SHIPSITE_ENVIRONMENT === "production" ? "prod" : "test";
  const buyerToken = readBuyerToken(request);

  // The fetch-caller lookup (Accept: application/json): GET/POST answer the
  // buyer's orders and licence key as JSON — read-only, no checkout, grant
  // or cancel — with 401 when the request carries neither identity. Browser
  // navigations keep the pages below, unchanged.
  if (!wantsHtml(request) && (request.method === "GET" || request.method === "POST")) {
    return portalLookup(request, env, mode, buyerToken);
  }

  // A signed-out browser navigation (no buyer token and no session) goes to
  // sign-in first and returns to the portal afterwards. A visitor whose
  // browser holds a buyer token keeps the portal without signing in.
  if (
    request.method === "GET" &&
    wantsHtml(request) &&
    !buyerToken &&
    !(request.headers.get("cookie") || "").includes("srv_session=")
  ) {
    return new Response(null, {
      status: 302,
      headers: {
        location: "/api/auth/google/start?returnTo=%2Fapi%2Fpay%2Fportal",
        "cache-control": "no-store",
      },
    });
  }

  if (request.method === "POST") {
    let form;
    try {
      form = await request.formData();
    } catch {
      return errorPage(request, 400, "bad_request");
    }
    const orderId = String(form.get("order") || "").trim();
    const token = String(form.get("token") || "").trim();
    if (!/^ord_[0-9a-f]{16}$/.test(orderId) || !buyerToken) {
      return errorPage(request, 404, "order_not_found");
    }
    if (token !== (await portalCancelToken(orderId, buyerToken))) {
      return errorPage(request, 403, "portal_forbidden");
    }
    const row = await env.DB
      .prepare(
        `SELECT id, status, provider_subscription FROM shipsite_orders
         WHERE id = ?1 AND buyer_token = ?2 AND mode = ?3`,
      )
      .bind(orderId, buyerToken, mode)
      .first();
    if (!row) return errorPage(request, 404, "order_not_found");
    if (row.status === "paid" && row.provider_subscription) {
      const client = clientFor(env);
      let providerOk = false;
      if (client) {
        try {
          await client.customer.cancelSubscription({ orderId: row.provider_subscription });
          providerOk = true;
        } catch (err) {
          console.error("pay portal: provider cancel by order failed", String(err));
          try {
            await client.customer.cancelSubscription({ subscriptionId: row.provider_subscription });
            providerOk = true;
          } catch (err2) {
            console.error("pay portal: provider cancel by subscription failed", String(err2));
          }
        }
      }
      if (providerOk) {
        const eventId = `evs_${(await sha256Hex(`portal-cancel:${orderId}`)).slice(0, 16)}`;
        await env.DB
          .prepare(
            `INSERT INTO shipsite_events (id, name, path, props, occurred_at)
             VALUES (?1, 'subscription_cancel_requested', NULL, ?2, ?3)
             ON CONFLICT (id) DO NOTHING`,
          )
          .bind(
            eventId,
            JSON.stringify({ order_id: await orderDigest(orderId) }),
            new Date().toISOString(),
          );
        return portalPage(request, env, mode, "cancelled");
      }
      return portalPage(request, env, mode, "cancel-failed");
    }
    return portalPage(request, env, mode, "nothing-to-cancel");
  }

  if (request.method !== "GET") return errorPage(request, 405, "method_not_allowed");
  return portalPage(request, env, mode, "");
}

// The JSON lookup behind GET/POST /api/pay/portal for fetch callers (the
// self-service order finder, the tool pages' licence check): the buyer's
// own orders and licence key as { orders, licence }, resolved from the
// guest purchase cookie and/or the Google session — the same identities the
// HTML portal serves — and 401 when the request carries neither. Read-only:
// it grants nothing, charges nothing and never touches the checkout path.
async function portalLookup(request, env, mode, buyerToken) {
  // Google-session identity: /api/auth/me verifies the signed session cookie
  // itself (signature and expiry) and returns the plan that account's paid
  // orders grant, so the portal never re-implements session verification.
  let sessionEmail = null;
  let sessionPlan = null;
  try {
    const me = await handleAuthApi(request, env, new URL("/api/auth/me", request.url));
    if (me.status === 200) {
      const answer = await me.json();
      if (answer?.signedIn && typeof answer.email === "string" && answer.email) {
        sessionEmail = answer.email;
        sessionPlan = typeof answer.plan === "string" && answer.plan ? answer.plan : "free";
      }
    }
  } catch (err) {
    console.error("pay portal: session lookup failed", String(err));
  }

  if (!buyerToken && !sessionEmail) {
    return json(
      {
        error: "not_signed_in",
        message:
          "No buyer identity on this request. Open the portal in the browser you paid on, or sign in with Google.",
        sign_in_url: "/api/auth/google/start?returnTo=%2Fapi%2Fpay%2Fportal",
      },
      401,
    );
  }

  // This environment's orders for either identity, newest first; a buyer who
  // checked out as a guest and later signed in sees both sets. account_id is
  // the schema's (migrations/0004) session join, the same one /api/auth/me
  // reads the account plan from.
  const rows = [];
  const seen = new Set();
  const queries = [];
  if (buyerToken) {
    queries.push(
      env.DB.prepare(
        `SELECT id, plan, period, amount_usd, currency, status, licence_key,
           provider_subscription, account_id, created_at, updated_at
         FROM shipsite_orders WHERE buyer_token = ?1 AND mode = ?2
         ORDER BY created_at DESC LIMIT 20`,
      ).bind(buyerToken, mode),
    );
  }
  if (sessionEmail) {
    queries.push(
      env.DB.prepare(
        `SELECT id, plan, period, amount_usd, currency, status, licence_key,
           provider_subscription, account_id, created_at, updated_at
         FROM shipsite_orders WHERE account_id = ?1 AND mode = ?2
         ORDER BY created_at DESC LIMIT 20`,
      ).bind(sessionEmail, mode),
    );
  }
  for (const query of queries) {
    try {
      for (const row of (await query.all()).results ?? []) {
        if (row && row.id && !seen.has(row.id)) {
          seen.add(row.id);
          rows.push(row);
        }
      }
    } catch (err) {
      console.error("pay portal: order lookup failed", String(err));
    }
  }
  rows.sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));

  const orders = rows.map((row) => {
    const paid = row.status === "paid" && Boolean(row.licence_key);
    return {
      id: row.id,
      plan: row.plan ?? null,
      period: row.period ?? null,
      amount_usd: row.amount_usd ?? null,
      currency: row.currency ?? null,
      status: row.status ?? null,
      paid,
      licence_key: paid ? row.licence_key : null,
      subscription: Boolean(row.provider_subscription),
      created_at: row.created_at ?? null,
      updated_at: row.updated_at ?? null,
    };
  });

  // The licence key-recovery hands back: the newest paid order's key.
  // Lifetime grants the same Pro entitlements — the pages check "pro".
  const paidRow = rows.find((row) => row.status === "paid" && row.licence_key);
  const licence = paidRow
    ? {
        licence_key: paidRow.licence_key,
        plan: paidRow.plan === "pro-lifetime" ? "pro" : (paidRow.plan ?? null),
        period: paidRow.period ?? null,
        order_id: paidRow.id,
        max_devices: 3,
        active: true,
      }
    : null;

  return json(
    {
      signedIn: Boolean(sessionEmail),
      guest: Boolean(buyerToken),
      email: sessionEmail,
      plan: sessionPlan ?? (licence ? "pro" : "free"),
      orders,
      licence,
    },
    200,
  );
}

async function portalOrderCard(row, buyerToken) {
  const period = row.period === "annual" ? "yearly" : "monthly";
  const paid = row.status === "paid";
  const status = paid
    ? "Paid and active"
    : "Waiting for payment — you can <a href=\"/api/pay/return?order=" + row.id + "\">go back to the checkout</a>";
  let action = "";
  if (paid) {
    if (row.provider_subscription) {
      const cancelled = await env.DB.prepare(
        `SELECT id FROM shipsite_events WHERE id = ?1`,
      )
        .bind(`evs_${(await sha256Hex(`portal-cancel:${row.id}`)).slice(0, 16)}`)
        .first();
      action = cancelled
        ? '<p class="keynote">Cancellation requested — nothing more will be charged after your paid period ends, and the licence stays active until then.</p>'
        : `<form method="post" action="/api/pay/portal">
             <input type="hidden" name="order" value="${row.id}">
             <input type="hidden" name="token" value="${await portalCancelToken(row.id, buyerToken)}">
             <button type="submit">Cancel this subscription</button>
           </form>`;
    } else {
      action =
        '<p class="keynote">No renewal is on file for this order. To stop a renewal or ask for a refund, write through the <a href="/contact/">contact page</a> with your licence key.</p>';
    }
  }
  return `<div class="keybox">
    <p class="keyline"><strong>Pro · ${period}</strong> · ${row.amount_usd} ${row.currency} · ${status}</p>
    ${paid ? `<p class="keyline">Licence key: <code>${row.licence_key ?? ""}</code> (valid on up to 3 devices)</p>` : ""}
    ${action}
  </div>`;
}

async function portalPage(request, env, mode, banner) {
  const buyerToken = readBuyerToken(request);
  let rows = [];
  if (buyerToken) {
    try {
      rows =
        (
          await env.DB
            .prepare(
              `SELECT id, period, amount_usd, currency, status, licence_key, provider_subscription, created_at
               FROM shipsite_orders WHERE buyer_token = ?1 AND mode = ?2
               ORDER BY created_at DESC LIMIT 20`,
            )
            .bind(buyerToken, mode)
            .all()
        ).results ?? [];
    } catch (err) {
      console.error("pay portal: order lookup failed", String(err));
    }
  }
  let bannerHtml = "";
  if (banner === "cancelled") {
    bannerHtml =
      '<p>The cancellation was requested — nothing more will be charged after your paid period ends. Your licence stays active until then.</p>';
  } else if (banner === "cancel-failed") {
    bannerHtml =
      '<p>The cancellation could not be completed just now. Please try again in a moment, or write through the <a href="/contact/">contact page</a> with your licence key.</p>';
  }
  let cardsHtml = "";
  if (rows.length) {
    const cards = [];
    for (const row of rows) cards.push(await portalOrderCard(row, buyerToken));
    cardsHtml = cards.join("\n");
  } else {
    cardsHtml = `<p>No Pro order is saved in this browser. Orders are tied to the browser you paid on — open this page there to see your order, get your licence key back or cancel. If you no longer have that browser, write through the <a href="/contact/">contact page</a> with your licence key and the order can be found for you.</p>`;
  }
  const body = `<div class="brand"><strong>Slowed and Reverb</strong> · Billing portal</div>
    <h1>Manage your Pro plan</h1>
    ${bannerHtml}
    ${cardsHtml}
    <div class="actions">
      <a class="primary" href="/pricing/">Back to pricing</a>
      <a class="ghost" href="/contact/">Contact</a>
    </div>`;
  return pageShell("Manage your Pro plan", body, 200);
}
