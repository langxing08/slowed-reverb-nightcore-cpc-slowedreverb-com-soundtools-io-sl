// Google sign-in for the site's visitor accounts (owner-accounts.md,
// "Sign-in"): the header's Sign in control starts OAuth here, Google calls
// the callback back, and the Worker turns the verified Google identity into
// a signed session cookie. No account table: the session is a signed payload
// (email, name, picture, expiry) that only this Worker's key can write, so
// the pages' /api/auth/me reads the identity straight out of the cookie.
// The signing key is derived from the Worker's own GOOGLE_CLIENT_SECRET,
// which never leaves the Worker; nothing about the session is readable or
// forgeable from the visitor's side (the hint cookie only says "a session
// cookie may exist", so signed-out visitors make no extra request).
//
// State (CSRF) is the same construction with a 10-minute life and a cookie
// that must match the query value at the callback; the return path rides
// inside the signed state, and is re-validated as a same-origin relative
// path before any redirect — never taken from query or remote data.
import { json, getCookie, hmacHex, safeEqualHex, randomHex, sessionCookie, clearSessionCookie } from "./util.mjs";
import { errorPage, wantsHtml, humanPage } from "./util.mjs";

const SESSION_SECONDS = 60 * 60 * 24 * 30;
const STATE_COOKIE = "shipsite_oauth_state";
// The readable hint cookie (AccountArea reads document.cookie; the session
// itself is HttpOnly). Two names are cleared/written so both the starter's
// name and any older name expire with the session.
const HINT_COOKIES = ["srv_session_hint", "shipsite_session_hint"];

function sessionKey(env) {
  return `shipsite-session:${env.GOOGLE_CLIENT_SECRET || ""}`;
}

const b64urlEncode = (text) => btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function b64urlDecode(text) {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/");
  return atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
}

async function signedToken(env, payload) {
  const body = b64urlEncode(JSON.stringify(payload));
  return `${body}.${await hmacHex(sessionKey(env), body)}`;
}

async function readToken(env, token) {
  if (typeof token !== "string" || !token) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!safeEqualHex(sig, await hmacHex(sessionKey(env), body))) return null;
  try {
    const payload = JSON.parse(b64urlDecode(body));
    return payload && typeof payload === "object" ? payload : null;
  } catch {
    return null;
  }
}

// Only a same-origin relative path is a legal return target (never a scheme,
// never a protocol-relative host): anything else falls back to the home page.
function safeReturnTo(value) {
  if (typeof value !== "string") return "/";
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/";
  if (value.toLowerCase().startsWith("/api/")) {
    // One API route may be a return target: the checkout, so a signed-out
    // buy press lands back on the checkout it opened once Google finishes
    // (done-criteria D06: sign-in first, then the same checkout).
    if (!value.toLowerCase().startsWith("/api/pay/checkout")) return "/";
  }
  return value;
}

function googleReady(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

function callbackUri(request) {
  return new URL(request.url).origin + "/api/auth/google/callback";
}

function html(headers) {
  return headers instanceof Headers ? headers : new Headers(headers);
}

export async function handleAuthApi(request, env, url) {
  const path = url.pathname;

  if (path === "/api/auth/config") {
    const ready = googleReady(env);
    return json({ sign_in_ready: ready, ready, provider: ready ? "google" : null });
  }

  if (path === "/api/auth/google/start") {
    if (!googleReady(env)) {
      return errorPage(request, 503, "signin_not_configured", "Sign-in is not available", "Google sign-in is not connected on this Worker yet. It turns itself on once the Google client credentials are bound.");
    }
    if (request.method !== "GET") {
      return json({ error: "method_not_allowed" }, 405, { Allow: "GET" });
    }
    const returnTo = safeReturnTo(url.searchParams.get("returnTo"));
    const state = await signedToken(env, { n: randomHex(12), r: returnTo, e: Date.now() + 10 * 60 * 1000 });
    const authorize = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authorize.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
    authorize.searchParams.set("redirect_uri", callbackUri(request));
    authorize.searchParams.set("response_type", "code");
    authorize.searchParams.set("scope", "openid email profile");
    authorize.searchParams.set("state", state);
    authorize.searchParams.set("prompt", "select_account");
    const headers = new Headers({ location: authorize.toString(), "cache-control": "no-store" });
    headers.append("set-cookie", `${STATE_COOKIE}=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
    return new Response(null, { status: 302, headers });
  }

  if (path === "/api/auth/google/callback") {
    if (!googleReady(env)) {
      return errorPage(request, 503, "signin_not_configured", "Sign-in is not available", "Google sign-in is not connected on this Worker yet.");
    }
    if (request.method !== "GET") {
      return json({ error: "method_not_allowed" }, 405, { Allow: "GET" });
    }
    const code = url.searchParams.get("code") || "";
    const state = url.searchParams.get("state") || "";
    const cookieState = getCookie(request, STATE_COOKIE) || "";
    const statePayload = state === cookieState ? await readToken(env, state) : null;
    const returnTo = statePayload && typeof statePayload.r === "string" ? safeReturnTo(statePayload.r) : "/";
    if (!code || !statePayload) {
      return errorPage(request, 400, "signin_failed", "Sign-in did not finish", "The sign-in request was invalid or expired. Please try the Sign in button again.");
    }

    // Exchange the one-time code for tokens (Google's token endpoint).
    let tokens;
    try {
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: env.GOOGLE_CLIENT_ID,
          client_secret: env.GOOGLE_CLIENT_SECRET,
          redirect_uri: callbackUri(request),
          grant_type: "authorization_code",
        }),
      });
      if (!tokenResponse.ok) throw new Error(`token ${tokenResponse.status}`);
      tokens = await tokenResponse.json();
    } catch {
      return errorPage(request, 502, "signin_provider_error", "Google sign-in failed", "Google did not confirm the sign-in. Please try again in a moment.");
    }
    if (!tokens || typeof tokens.id_token !== "string" || !tokens.id_token) {
      return errorPage(request, 502, "signin_provider_error", "Google sign-in failed", "Google did not confirm the sign-in. Please try again in a moment.");
    }

    // Verify the id_token against Google before any session is issued.
    let info;
    try {
      const infoResponse = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(tokens.id_token)}`);
      if (!infoResponse.ok) throw new Error(`tokeninfo ${infoResponse.status}`);
      info = await infoResponse.json();
    } catch {
      return errorPage(request, 502, "signin_provider_error", "Google sign-in failed", "Google did not confirm the sign-in. Please try again in a moment.");
    }
    const verified =
      info &&
      info.aud === env.GOOGLE_CLIENT_ID &&
      String(info.email_verified) === "true" &&
      typeof info.email === "string" &&
      Number(info.exp) * 1000 > Date.now() &&
      String(info.iss || "").includes("accounts.google.com");
    if (!verified) {
      return errorPage(request, 400, "signin_failed", "Sign-in did not finish", "The Google account could not be verified. Please try the Sign in button again.");
    }

    const session = await signedToken(env, {
      email: String(info.email).slice(0, 254),
      name: typeof info.name === "string" ? info.name.slice(0, 120) : null,
      picture: typeof info.picture === "string" && info.picture.startsWith("https://") ? info.picture : null,
      e: Date.now() + SESSION_SECONDS * 1000,
    });
    const headers = new Headers({ location: returnTo, "cache-control": "no-store" });
    headers.append("set-cookie", sessionCookie(session, SESSION_SECONDS));
    for (const name of HINT_COOKIES) {
      headers.append("set-cookie", `${name}=1; Path=/; Secure; SameSite=Lax; Max-Age=${SESSION_SECONDS}`);
    }
    headers.append("set-cookie", `${STATE_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
    return new Response(null, { status: 303, headers });
  }

  if (path === "/api/auth/me") {
    const session = await readToken(env, getCookie(request, "srv_session"));
    const valid = session && typeof session.email === "string" && Number(session.e) > Date.now();
    if (!valid) {
      if (wantsHtml(request)) return humanPage("Signed out", "You are signed out", "Use the Sign in button in the header to sign in with Google.", "", 401);
      return json({ signedIn: false, error: "not_signed_in" }, 401);
    }
    const account = { email: session.email, name: session.name || null, picture: session.picture || null };
    if (wantsHtml(request)) return humanPage("Signed in", "You are signed in", `Signed in as ${account.email}.`, "");
    // The plan travels with the account (done-criteria D07): a paid order
    // granted to this email is the plan, wherever the visitor signs in.
    let plan = "free";
    let subscription = false;
    if (env.DB) {
      try {
        const row = await env.DB
          .prepare(
            `SELECT plan, period FROM shipsite_orders
             WHERE account_id = ?1 AND status = 'paid'
             ORDER BY updated_at DESC LIMIT 1`,
          )
          .bind(account.email)
          .first();
        if (row && typeof row.plan === "string" && row.plan) {
          // The lifetime tier grants the same Pro entitlements; the plan the
          // pages check is "pro" either way.
          plan = row.plan === "pro-lifetime" ? "pro" : row.plan;
          subscription = row.period === "monthly" || row.period === "annual";
        }
      } catch (err) {
        console.error("auth me: plan lookup failed", String(err));
      }
    }
    return json({
      signedIn: true,
      account,
      user: account,
      email: account.email,
      name: account.name,
      plan,
      subscription,
    });
  }

  if (path === "/api/auth/logout") {
    const headers = new Headers({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    headers.append("set-cookie", clearSessionCookie());
    for (const name of HINT_COOKIES) {
      headers.append("set-cookie", `${name}=; Path=/; Secure; SameSite=Lax; Max-Age=0`);
    }
    if (request.method === "GET" && wantsHtml(request)) {
      return humanPage("Signed out", "You are signed out", "Your session has ended on this device.", "", 200);
    }
    return new Response(JSON.stringify({ signedIn: false, ok: true }), { status: 200, headers });
  }

  return json({ error: "not_found", message: "Unknown auth route." }, 404);
}
