// First-party API: the contact form and the event log every page reports to.
import { json, readJson, sha256Hex, validEmail, rateLimit, visitorKey, errorPage, safeEqualHex } from "./util.mjs";
import { ensureSchema } from "./schema.mjs";

// The money events — and trial_task, the per-job measurement row — are the
// Worker's own knowledge (owner-accounts.md, "Events"): a browser can send
// anything, and a payment or a job the page reported is no payment or job.
// They are written only by the backend modules (pay.mjs, trial-task.mjs) —
// straight into shipsite_events with "evs_" ids — so this public endpoint
// refuses them and stores nothing.
const SERVER_ONLY_EVENTS = new Set(["purchase", "refund", "checkout_started", "checkout_completed", "trial_task"]);

const EMAIL_RE = validEmail;

export async function handleSiteApi(request, env, url) {
  const path = url.pathname;

  if (path === "/api/_site/contact" && request.method === "POST") {
    // 5 messages per visitor per hour. Keyed on QA's visit id when present,
    // never on the preview's shared egress IP alone.
    const key = visitorKey(request);
    if (!rateLimit("contact:" + key, 5, 60 * 60 * 1000)) {
      return json({ error: "rate_limited", message: "You have sent several messages recently. Please try again later." }, 429);
    }
    const body = await readJson(request);
    const name = typeof body?.name === "string" ? body.name.trim().slice(0, 200) : "";
    const email = typeof body?.email === "string" ? body.email.trim() : "";
    const message = typeof body?.message === "string" ? body.message.trim().slice(0, 5000) : "";
    if (!EMAIL_RE(email) || message.length < 1) {
      return json({ error: "invalid_input", message: "An email address for the reply and a message are both required." }, 400);
    }
    if (!env.DB) return json({ error: "db_unavailable" }, 503);
    await ensureSchema(env.DB);
    // Documented inbox schema (owner-accounts.md): id msg_ + 16 hex chars,
    // the page it was sent from, the form's fields as one JSON payload, and
    // the stored time as an ISO string.
    const fromPath =
      typeof body?.path === "string" && body.path.startsWith("/") ? body.path.slice(0, 256) : null;
    const payload = JSON.stringify({ name: name || null, email, message });
    await env.DB.prepare(
      "INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)"
    )
      .bind(`msg_${randomHex(8)}`, fromPath, payload, new Date().toISOString())
      .run();
    return json({ ok: true });
  }

  if (path === "/api/_site/events" && request.method === "POST") {
    const key = visitorKey(request);
    if (!rateLimit("events:" + key, 120, 60000)) return json({ error: "rate_limited" }, 429);
    const body = await readJson(request);
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 100 || !/^[\w.-]+$/.test(name)) {
      return json({ error: "invalid_input", message: "An event name is required." }, 400);
    }
    if (SERVER_ONLY_EVENTS.has(name)) {
      return json({ error: "server_only_event", message: "This event is recorded by the site's backend only." }, 400);
    }
    const pathName = typeof body?.path === "string" ? body.path.slice(0, 256) : null;
    const props = body?.props && typeof body.props === "object" && !Array.isArray(body.props) ? JSON.stringify(body.props).slice(0, 4096) : null;
    if (!env.DB) return json({ error: "db_unavailable" }, 503);
    await ensureSchema(env.DB);
    await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?, ?, ?, ?, ?)")
      .bind(`evt_${randomHex(8)}`, name, pathName, props, new Date().toISOString())
      .run();
    return json({ ok: true });
  }

  if (path === "/api/_site/events" && request.method === "GET") {
    // Owner-only read of the funnel, including the money events the browser
    // may never write. The token lives only in the Workers' secrets; without
    // it — or with the wrong one — this address is a plain 404 page, so a
    // visitor never sees raw JSON or an error here.
    const expected = env.EVENTS_READ_TOKEN;
    const given = request.headers.get("x-events-token") || url.searchParams.get("token") || "";
    const [givenHash, expectedHash] = await Promise.all([sha256Hex(given), sha256Hex(expected)]);
    const ok =
      typeof expected === "string" &&
      expected.length >= 16 &&
      typeof given === "string" &&
      safeEqualHex(givenHash, expectedHash);
    if (!ok) {
      return errorPage(
        request,
        404,
        "not_found",
        "Page not found",
        "The address you opened does not exist on this site."
      );
    }
    if (!env.DB) return json({ error: "db_unavailable" }, 503);
    await ensureSchema(env.DB);
    const byName = await env.DB.prepare(
      "SELECT name, COUNT(*) AS count FROM shipsite_events GROUP BY name ORDER BY count DESC"
    ).all();
    const money = await env.DB.prepare(
      "SELECT id, name, path, props, occurred_at FROM shipsite_events " +
        "WHERE name IN ('checkout_completed', 'paywall_shown') ORDER BY occurred_at DESC LIMIT 200"
    ).all();
    return json({
      ok: true,
      counts: byName.results || [],
      funnel: (money.results || []).filter((row) => row.name === "checkout_completed"),
      paywallShown: (money.results || []).filter((row) => row.name === "paywall_shown"),
      generatedAt: new Date().toISOString()
    });
  }

  return json({ error: "not_found" }, 404);
}

import { randomHex } from "./util.mjs";
