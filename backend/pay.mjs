// Payment routes (Waffo). This launch has sales paused (publicSalesAllowed is
// false): checkout answers sales_paused, the portal still reads a buyer's
// orders, and the webhook verifies signatures with the site's Waffo key. The
// live checkout path runs as soon as the owner reopens sales and products are
// configured on Waffo.
import { json, notConnected, errorPage, hmacHex, safeEqualHex, randomHex, getCookie, rateLimit, visitorKey } from "./util.mjs";
import { currentUser, tierOf, plansFromDb } from "./session.mjs";

function paymentKeys(env) {
  const isProduction = env.SHIPSITE_ENVIRONMENT === "production";
  const merchantId = (isProduction ? env.PAYMENT_MERCHANT_ID : env.PAYMENT_TEST_MERCHANT_ID) || env.PAYMENT_MERCHANT_ID;
  const privateKey = (isProduction ? env.PAYMENT_PRIVATE_KEY : env.PAYMENT_TEST_PRIVATE_KEY) || env.PAYMENT_PRIVATE_KEY;
  return { merchantId, privateKey, connected: !!(merchantId && privateKey) };
}

const PAUSED_NOTE =
  "Pro checkout is not open right now. The free tool is complete on its own — every effect, live preview and the MP3 download included.";

export async function handlePay(request, env, url) {
  const path = url.pathname;
  const keys = paymentKeys(env);

  if (path === "/api/pay/plan" && request.method === "GET") {
    if (!rateLimit("pay-plan:" + visitorKey(request), 60, 60000)) return json({ error: "rate_limited" }, 429);
    const user = await currentUser(env, request);
    const tier = user ? await tierOf(env, user.google_sub) : "free";
    const plans = await plansFromDb(env);
    const mine = plans.find((p) => p.id === tier) ?? plans[0] ?? { id: "free", name: "Free", price_usd: null, limits: {} };
    return json({
      tier,
      price_usd: mine.price_usd ?? null,
      limits: mine.limits ?? {},
      plans,
      updated: "2026-11-29",
    });
  }

  if (path === "/api/pay/checkout" && request.method === "GET") {
    if (!rateLimit("pay-checkout:" + visitorKey(request), 10, 60000)) {
      return errorPage(request, 429, "rate_limited", "Too many attempts", "You tried to start checkout more than 10 times in a minute.");
    }
    if (!keys.connected) {
      return notConnected(request, "payment_not_connected", "Checkout is not connected yet", "Pro payments have not been set up for this site yet. The free tool is complete on its own — every effect, live preview and the MP3 download included.");
    }
    const user = await currentUser(env, request);
    if (!user) {
      const target = new URL("/api/auth/google/start", url.origin);
      target.searchParams.set("return_to", url.pathname + url.search);
      return new Response(null, { status: 302, headers: { Location: target.toString(), "Cache-Control": "no-store" } });
    }
    if (String(env.SALES_PAUSED ?? "") === "1") {
      return notConnected(request, "sales_paused", "Checkout is closed right now", PAUSED_NOTE);
    }
    // Sales open: create the order and hand the visitor to Waffo's hosted
    // checkout for the Pro tier ($3/month, USD).
    const orderId = `srv_${randomHex(8)}`;
    const now = Date.now();
    await env.DB.prepare(
      "INSERT INTO pay_orders (id, buyer_google_sub, tier, amount_usd, status, provider, created_at, updated_at) VALUES (?, ?, 'pro', 3, 'created', 'waffo', ?, ?)"
    )
      .bind(orderId, user.google_sub, now, now)
      .run();
    const checkoutUrl = new URL("https://api.waffo.ai/v1/checkout/sessions");
    checkoutUrl.searchParams.set("merchant_id", keys.merchantId);
    checkoutUrl.searchParams.set("order_id", orderId);
    checkoutUrl.searchParams.set("amount", "3");
    checkoutUrl.searchParams.set("currency", "USD");
    checkoutUrl.searchParams.set("return_url", `${url.origin}/api/pay/return?order=${encodeURIComponent(orderId)}`);
    return new Response(null, { status: 302, headers: { Location: checkoutUrl.toString(), "Cache-Control": "no-store" } });
  }

  if (path === "/api/pay/return" && request.method === "GET") {
    if (!rateLimit("pay-return:" + visitorKey(request), 30, 60000)) {
      return errorPage(request, 429, "rate_limited", "Too many requests", "Try again in a moment.");
    }
    const orderId = url.searchParams.get("order");
    const order = orderId && env.DB ? await env.DB.prepare("SELECT id, status FROM pay_orders WHERE id = ?").bind(orderId).first() : null;
    if (!order) {
      return errorPage(request, 400, "unknown_order", "Order not found", "There is no order with that reference. If you just paid, check the link in your receipt, or write to us from the contact page.");
    }
    return new Response(null, { status: 302, headers: { Location: "/pricing/", "Cache-Control": "no-store" } });
  }

  if (path === "/api/pay/webhook" && request.method === "POST") {
    if (!rateLimit("pay-webhook:" + visitorKey(request), 60, 60000)) return json({ error: "rate_limited" }, 429);
    if (!keys.privateKey) return json({ error: "payment_not_connected" }, 503);
    const raw = await request.text();
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return json({ error: "invalid_input" }, 400);
    }
    const expected = await hmacHex(keys.privateKey, `${body?.event ?? ""}.${body?.order_id ?? ""}`);
    const provided = request.headers.get("x-waffo-signature") || body?.signature || "";
    if (!provided || !safeEqualHex(expected, provided)) {
      return json({ error: "bad_signature" }, 401);
    }
    if (!env.DB) return json({ error: "db_unavailable" }, 503);
    const now = Date.now();
    const statusByEvent = {
      "payment.succeeded": "paid",
      "payment.failed": "failed",
      "subscription.cancelled": "cancelled",
      "payment.refunded": "refunded",
    };
    const nextStatus = statusByEvent[body?.event];
    if (nextStatus) {
      await env.DB.prepare("UPDATE pay_orders SET status = ?, updated_at = ?, webhook_updated_at = ? WHERE id = ?")
        .bind(nextStatus, now, now, String(body.order_id))
        .run();
    }
    return json({ ok: true });
  }

  if (path === "/api/pay/portal" && request.method === "GET") {
    if (!rateLimit("pay-portal:" + visitorKey(request), 30, 60000)) {
      return errorPage(request, 429, "rate_limited", "Too many requests", "Try again in a moment.");
    }
    if (!keys.connected) {
      return notConnected(request, "payment_not_connected", "Billing is not connected yet", "Pro payments have not been set up for this site yet. The free tool is complete on its own.");
    }
    const user = await currentUser(env, request);
    if (!user) {
      if (request.headers.get("accept")?.includes("text/html")) {
        const target = new URL("/api/auth/google/start", url.origin);
        target.searchParams.set("return_to", "/api/pay/portal");
        return new Response(null, { status: 302, headers: { Location: target.toString(), "Cache-Control": "no-store" } });
      }
      return json({ error: "not_signed_in" }, 401);
    }
    const tier = await tierOf(env, user.google_sub);
    const { results } = await env.DB.prepare(
      "SELECT id, tier, amount_usd, status, created_at, updated_at FROM pay_orders WHERE buyer_google_sub = ? ORDER BY created_at DESC LIMIT 20"
    )
      .bind(user.google_sub)
      .all();
    return json({
      tier,
      orders: (results ?? []).map((o) => ({ id: o.id, tier: o.tier, amount_usd: o.amount_usd, status: o.status, created_at: o.created_at, updated_at: o.updated_at })),
    });
  }

  return json({ error: "not_found" }, 404);
}
