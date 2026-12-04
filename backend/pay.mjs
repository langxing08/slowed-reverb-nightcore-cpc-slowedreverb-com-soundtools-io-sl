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
import { json, randomHex, sha256Hex } from "./util.mjs";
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

// --- The checkout funnel step (owner-accounts.md, "Events",
// selling-funnel.v1) ---------------------------------------------------------
// The checkout route (/api/pay/checkout) does not exist yet: the pricing
// contract holds sales and the site sells nothing, so there is no charge
// path to add. The step is landed on this path so the day checkout ships, it
// writes checkout_started — the route reads the funnel query the page's
// delegate put on the clicked CTA link (readCheckoutFunnelQuery below),
// opens the provider's checkout with the metadata the contract names
// (shipsite_plan, shipsite_offer, shipsite_variant, shipsite_moment,
// shipsite_ref — the webhook reads the same keys back into purchase), and
// calls recordCheckoutStarted once the checkout exists. Like
// checkout_completed above, the row carries an "evs_" id derived from the
// checkout id, so a retry cannot write it twice; and POST
// /api/_site/events refuses the money names, so checkout_started can only
// ever be written here, from a route a real checkout passes through.
const FUNNEL_MOMENTS = new Set(["wait", "limit", "result", "export", "return", "page"]);
const FUNNEL_TAG = /^[a-z0-9][a-z0-9_.-]{0,39}$/i;
const FUNNEL_REF = /^[0-9a-f]{16}$/i;

// The funnel query on every data-shipsite-cta link:
// ?sfr=<ref>&offer=<offer>&variant=<variant>&moment=<moment>. Each value is
// kept only when it is short and plain (owner-accounts.md): sfr exactly 16
// hex characters, tags matching the contract's pattern, moment one of the
// funnel's list. Anything else is dropped.
export function readCheckoutFunnelQuery(searchParams) {
  const keep = (name, test) => {
    const value = searchParams.get(name);
    return value && test.test(value) ? value : null;
  };
  return {
    ref: keep("sfr", FUNNEL_REF),
    offerId: keep("offer", FUNNEL_TAG),
    variantId: keep("variant", FUNNEL_TAG),
    moment: keep("moment", (value) => FUNNEL_MOMENTS.has(value.toLowerCase())),
  };
}

// checkout_started: written by the checkout route the day a checkout opens —
// once per checkout (the id is derived from the checkout id), with props
// {plan_id, offer_id, variant, moment, ref}, plus test: true when the
// checkout runs in the provider's test mode. Returns {ok: false, skipped}
// when the caller brings no plan id or no database, so the route can still
// open the checkout without pretending the step was recorded.
export async function recordCheckoutStarted(env, checkout) {
  const planId = firstString(checkout?.planId);
  if (!planId) return { ok: false, skipped: "missing_plan" };
  if (!env?.DB) return { ok: false, skipped: "db_unavailable" };
  const props = { plan_id: planId };
  const offer = firstString(checkout?.offerId);
  const variant = firstString(checkout?.variantId);
  const momentRaw = firstString(checkout?.moment);
  const ref = firstString(checkout?.ref);
  const moment = momentRaw && FUNNEL_MOMENTS.has(momentRaw.toLowerCase()) ? momentRaw.toLowerCase() : null;
  if (offer && FUNNEL_TAG.test(offer)) props.offer_id = offer;
  if (variant && FUNNEL_TAG.test(variant)) props.variant = variant;
  if (moment) props.moment = moment;
  if (ref && FUNNEL_REF.test(ref)) props.ref = ref;
  if (checkout?.mode === "test") props.test = true;
  const checkoutId = firstString(checkout?.checkoutId) || `pending_${randomHex(8)}`;
  await ensureSchema(env.DB);
  const eventId = `evs_${(await sha256Hex(`checkout_started:${checkoutId}`)).slice(0, 16)}`;
  await env.DB.prepare(
    `INSERT INTO shipsite_events (id, name, path, props, occurred_at)
     VALUES (?1, 'checkout_started', NULL, ?2, ?3)
     ON CONFLICT (id) DO NOTHING`,
  )
    .bind(eventId, JSON.stringify(props), new Date().toISOString())
    .run();
  return { ok: true, id: eventId };
}
