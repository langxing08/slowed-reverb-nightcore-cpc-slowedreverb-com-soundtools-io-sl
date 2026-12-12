// The payment webhook — the one path a real, successful checkout passes
// (owner-accounts.md, "Payments" and "Events"): the provider posts its
// signed event here, the SDK verifies the signature against Waffo's own
// public keys (the test and production keys are cryptographically separate,
// so a test key verifies no production event and vice versa), and only a
// verified paid checkout is persisted to shipsite_orders and written to
// shipsite_events as checkout_completed — with an "evs_" id, once per
// checkout, with props {plan, amount_usd, test}. Nothing else records the
// money events: there is no client route, no seed and no backfill, and POST
// /api/_site/events refuses the four money names, so checkout_completed can
// only ever be written here, from a payment the provider itself reports.
// The site sells nothing today (the pricing contract holds sales, "coming
// soon"), so as things stand the handler verifies and refuses every request
// without recording a row; it exists on this path so the day checkout
// ships, the funnel event is written by the code the money must pass.
import { verifyWebhook } from "@waffo/pancake-ts";
import { json, randomHex, sha256Hex, errorPage } from "./util.mjs";
import { ensureSchema } from "./schema.mjs";

const PROVIDER = "waffo";

// The paid-checkout reports: the first payment of a one-time order, and a
// subscription's first activation (docs.waffo.ai, webhook guide). Renewals
// (subscription.payment_succeeded) and refunds are not checkouts — their
// purchase/refund events belong to the entitlements round that ships plans,
// and are ignored here. The checkout session's own checkout.completed is a
// one-page-checkout state event that carries no amount and no metadata; the
// order's order.completed always follows it with the full details.
const PAID_CHECKOUT_EVENTS = new Set(["order.completed", "subscription.activated"]);

export async function handlePayApi(request, env, url) {
  // Selling report (owner-accounts.md, "Payments"): what the Worker holds
  // and would charge with. Honest even while the site sells nothing.
  if (url.pathname === "/api/pay/status") {
    return payStatus(request, env);
  }
  // No tier is for sale (the pricing contract holds sales; the pages show
  // no plans or prices), so checkout refuses honestly instead of charging
  // or pretending. The day a tier ships, /api/pay/checkout is the route
  // that builds the hosted checkout for it.
  if (url.pathname === "/api/pay/checkout" || url.pathname === "/api/pay/portal") {
    return errorPage(request, 503, "checkout_unavailable");
  }
  if (!url.pathname.startsWith("/api/pay/webhook")) {
    return json({ error: "not_found", message: "Unknown payment route." }, 404);
  }
  if (request.method !== "POST") {
    return json({ error: "method_not_allowed", message: "The payment webhook only accepts POST." }, 405, {
      Allow: "POST",
    });
  }

  // The signature is computed over the raw request body: read the body as
  // text first, parse only after it verifies.
  const raw = await request.text();
  const signature = request.headers.get("x-waffo-signature") ?? "";
  let event;
  try {
    event = verifyWebhook(raw, signature);
  } catch {
    // A webhook that does not verify is refused and grants — and records —
    // nothing.
    return json({ error: "invalid_signature", message: "Webhook signature verification failed." }, 400);
  }

  const eventType = typeof event?.eventType === "string" ? event.eventType : "";
  if (!PAID_CHECKOUT_EVENTS.has(eventType)) {
    // Anything else (checkout session state, renewals, refunds) is not a
    // completed checkout: acknowledge it so the provider stops retrying,
    // and record nothing.
    return json({ ok: true, ignored: eventType || "unrecognized_event" });
  }

  const data = event?.data ?? {};
  const meta = readMetadata(data.orderMetadata);
  const checkoutId = firstString(data.orderId, data.subscriptionId, event?.eventId);
  const amountUsd = toAmount(data.total);
  const paymentStatus = typeof data.paymentStatus === "string" ? data.paymentStatus : "succeeded";

  // A verified report that still lacks what a completed checkout needs is
  // logged, never recorded, and acknowledged so the provider does not retry
  // it forever.
  if (!checkoutId || paymentStatus !== "succeeded" || amountUsd === null) {
    console.error("pay webhook: paid event without the fields a checkout needs", {
      eventType,
      checkoutId: checkoutId ?? null,
      paymentStatus,
      total: data.total ?? null,
    });
    return json({ ok: true, ignored: "incomplete_paid_event" });
  }

  // The envelope states which environment the payment ran in; the SDK's
  // verification already proved the signature belongs to that key set.
  const mode = event?.mode === "test" ? "test" : "prod";
  const test = mode === "test";
  const plan = firstString(meta?.shipsite_tier_id, meta?.plan, meta?.tier, data.productName);
  const accountId = firstString(meta?.shipsite_account_id, meta?.account_id);
  const now =
    typeof event?.timestamp === "string" && event.timestamp ? event.timestamp : new Date().toISOString();

  if (!env.DB) return json({ error: "db_unavailable" }, 503);
  await ensureSchema(env.DB);

  // Once per checkout: the order row is keyed by the provider's order id
  // (UNIQUE), and the funnel event's id is derived from the same checkout
  // id, so a provider retry or a duplicate delivery writes neither twice.
  const orderId = `ord_${randomHex(8)}`;
  const eventId = `evs_${(await sha256Hex(`checkout_completed:${checkoutId}`)).slice(0, 16)}`;
  const results = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO shipsite_orders
        (id, provider, mode, checkout_id, plan, amount_usd, currency, status,
         account_id, provider_customer, provider_subscription, provider_payment,
         provider_invoice, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'paid', ?8, ?9, ?10, ?11, ?12, ?13, ?13)
       ON CONFLICT (checkout_id) DO NOTHING`,
    ).bind(
      orderId,
      PROVIDER,
      mode,
      checkoutId,
      plan,
      amountUsd,
      typeof data.currency === "string" ? data.currency : null,
      accountId,
      firstString(data.customerId, data.customer_id),
      firstString(data.subscriptionId),
      firstString(data.paymentId),
      firstString(data.invoiceId),
      now,
    ),
    env.DB.prepare(
      `INSERT INTO shipsite_events (id, name, path, props, occurred_at)
       VALUES (?1, 'checkout_completed', NULL, ?2, ?3)
       ON CONFLICT (id) DO NOTHING`,
    ).bind(eventId, JSON.stringify({ plan, amount_usd: amountUsd, test }), now),
  ]);
  const wrote = (results?.[1]?.meta?.changes ?? 0) > 0;
  return json({ ok: true, recorded: wrote, duplicate: !wrote });
}

function firstString(...values) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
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

// The status the platform reads on the live site (owner-accounts.md):
// keysBound says the payment keys exist, mode is read from the key set
// the checkout would charge with (the live keys are bound in production,
// the test keys on the preview), project is this site's project id, and
// products lists the product ids checkout charges with — none today,
// because no tier is for sale; an empty array is the true answer.
function payStatus(request, env) {
  const production = env.SHIPSITE_ENVIRONMENT === "production";
  const merchantId = production ? env.PAYMENT_MERCHANT_ID : env.PAYMENT_TEST_MERCHANT_ID;
  const privateKey = production ? env.PAYMENT_PRIVATE_KEY : env.PAYMENT_TEST_PRIVATE_KEY;
  const keysBound = Boolean(merchantId && privateKey);
  return json(
    {
      provider: env.PAYMENT_PROVIDER || PROVIDER,
      keysBound,
      mode: keysBound && production ? "live" : "test",
      project: env.SHIPSITE_PROJECT_ID || null,
      products: [],
    },
    200,
  );
}
