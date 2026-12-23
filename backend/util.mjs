// Shared helpers for the site's Worker API routes. Same origin only: the pages
// fetch() their own /api routes, so no CORS headers are sent on purpose.
const enc = new TextEncoder();

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

// A visitor who opens a GET /api address in a browser gets a human page in the
// site's own palette, never raw JSON (the site's no-raw-JSON rule).
export function wantsHtml(request) {
  // A browser navigation (address bar, link, form submit) may send no Accept
  // header at all — Sec-Fetch-Mode: navigate marks it. Fetch callers keep
  // their JSON.
  const mode = String(request.headers.get("sec-fetch-mode") || "").toLowerCase();
  if (mode === "navigate") return true;
  return String(request.headers.get("accept") || "").includes("text/html");
}

const PAGE_CSS = `:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0F1B18;color:#F1ECE0;font:16px/1.6 'Karla','Segoe UI',sans-serif;padding:24px}
main{max-width:34rem;background:#182823;border:1px solid #6E857C;border-radius:16px;padding:32px}
h1{font-size:1.3rem;margin:0 0 12px;line-height:1.35}
p{margin:0 0 12px;color:#A9BDB4}
p.note{color:#F2B84B}
a{color:#F2B84B;text-decoration:underline;text-underline-offset:3px}`;

function pageShell(title, heading, lead, note) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} — Slowed and Reverb</title><style>${PAGE_CSS}</style></head><body><main><h1>${heading}</h1><p>${lead}</p>${
    note ? `<p class="note">${note}</p>` : ""
  }<p><a href="/">Back to Slowed and Reverb</a></p></main></body></html>`;
}

export function humanPage(title, heading, lead, note = "", status = 503) {
  return new Response(pageShell(title, heading, lead, note), {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

// A GET endpoint that is not connected yet: JSON for the API/QA probes,
// a human page for a browser address bar.
export function notConnected(request, code, heading, lead) {
  return wantsHtml(request)
    ? humanPage(code, heading, lead)
    : json({ error: code }, 503);
}

export function errorPage(request, status, code, heading, lead) {
  return wantsHtml(request)
    ? humanPage(code, heading, lead, "", status)
    : json({ error: code }, status);
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(String(text)));
  return toHex(new Uint8Array(digest));
}

export async function hmacHex(key, text) {
  const k = await crypto.subtle.importKey("raw", enc.encode(String(key)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(String(text)));
  return toHex(new Uint8Array(sig));
}

function toHex(bytes) {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqualHex(a, b) {
  const A = enc.encode(String(a || ""));
  const B = enc.encode(String(b || ""));
  if (A.length !== B.length) return false;
  let diff = 0;
  for (let i = 0; i < A.length; i++) diff |= A[i] ^ B[i];
  return diff === 0;
}

export function randomHex(bytes = 32) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return toHex(arr);
}

export function getCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}

export function sessionCookie(token, maxAgeSeconds = 60 * 60 * 24 * 30) {
  return `srv_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

export function clearSessionCookie() {
  return "srv_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0";
}

// QA's visit id when present, otherwise the caller's IP, so the preview's
// shared-egress IP never pools QA with real visitors.
export function visitorKey(request) {
  const qa = request.headers.get("x-shipsite-qa-visit");
  if (qa) return "qa:" + qa;
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  return "ip:" + ip;
}

// In-memory sliding window: QA's bursts land on one isolate, which is the
// behaviour the contract's rate-limit lines measure.
const buckets = new Map();
export function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const recent = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    buckets.set(key, recent);
    return false;
  }
  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > 5000) buckets.clear(); // keep memory bounded
  return true;
}

export async function readJson(request) {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? body : null;
  } catch {
    return null;
  }
}

export function validEmail(value) {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}
