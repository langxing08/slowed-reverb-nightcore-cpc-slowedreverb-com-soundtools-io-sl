// Session + tier lookups shared by the auth and pay routes.
import { sha256Hex, getCookie } from "./util.mjs";

export async function currentUser(env, request) {
  const token = getCookie(request, "srv_session");
  if (!token || !env.DB) return null;
  const hash = await sha256Hex(token);
  const row = await env.DB.prepare(
    "SELECT google_sub, email, email_verified, expires_at FROM sessions WHERE token = ?"
  )
    .bind(hash)
    .first();
  if (!row || row.expires_at < Date.now()) return null;
  return row;
}

// The plan a signed-in visitor is on: their latest paid order's tier, else Free.
export async function tierOf(env, googleSub) {
  if (!googleSub || !env.DB) return "free";
  const row = await env.DB.prepare(
    "SELECT tier FROM pay_orders WHERE buyer_google_sub = ? AND status = 'paid' ORDER BY updated_at DESC LIMIT 1"
  )
    .bind(googleSub)
    .first();
  return row?.tier === "pro" ? "pro" : "free";
}

// The plan catalog: the tiers the site sells, read from pay_plans (seeded by
// migration 001_init) with the contract's numbers as the fallback.
export const PLAN_CATALOG = [
  { id: "free", name: "Free", price_usd: null, limits: { usage_per_month: 20, max_file_mb: 50, batch_size: null, formats: ["mp3-192"] } },
  {
    id: "pro",
    name: "Pro",
    price_usd: 3,
    limits: { usage_per_month: 100, max_file_mb: 200, batch_size: 10, formats: ["mp3-192", "mp3-320", "wav-16", "wav-24"] },
  },
];

export async function plansFromDb(env) {
  if (!env.DB) return PLAN_CATALOG;
  const { results } = await env.DB.prepare("SELECT tier, price_usd, limits_json FROM pay_plans WHERE active = 1").all();
  if (!Array.isArray(results) || results.length === 0) return PLAN_CATALOG;
  const byId = new Map(PLAN_CATALOG.map((p) => [p.id, p]));
  return results.map((row) => {
    const base = byId.get(row.tier);
    let limits = base?.limits ?? { usage_per_month: null, max_file_mb: null, batch_size: null, formats: ["mp3-192"] };
    try {
      limits = JSON.parse(row.limits_json);
    } catch {
      /* keep the seeded fallback */
    }
    return { id: row.tier, name: base?.name ?? row.tier, price_usd: row.price_usd ?? null, limits };
  });
}
