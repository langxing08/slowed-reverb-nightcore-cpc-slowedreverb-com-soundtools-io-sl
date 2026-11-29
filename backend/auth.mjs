// Google sign-in routes. The OAuth code path is complete and runs as soon as
// the owner saves GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET on the Worker; until
// then every route answers 503 google_not_connected (JSON for the API, a human
// page in the site's palette for a browser address bar).
import { json, notConnected, errorPage, sha256Hex, hmacHex, safeEqualHex, randomHex, getCookie, sessionCookie, clearSessionCookie, rateLimit, visitorKey } from "./util.mjs";
import { currentUser, tierOf } from "./session.mjs";

const GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO = "https://openidconnect.googleapis.com/v1/userinfo";

export async function handleAuth(request, env, url) {
  const path = url.pathname;

  if (path === "/api/auth/google/start" && request.method === "GET") {
    if (!rateLimit("auth-start:" + visitorKey(request), 20, 60000)) {
      return errorPage(request, 429, "rate_limited", "Too many attempts", "You tried to sign in more than 20 times in a minute. Try again in a moment.");
    }
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      return notConnected(request, "google_not_connected", "Sign-in is not connected yet", "Google sign-in has not been set up for this site yet. The free tool works completely without an account — nothing is stored, nothing is uploaded.");
    }
    const nonce = `${randomHex(16)}.${Date.now() + 10 * 60 * 1000}`;
    const state = `${nonce}.${await hmacHex(env.GOOGLE_CLIENT_SECRET, nonce)}`;
    const returnTo = url.searchParams.get("return_to") || "/";
    const redirectUri = `${url.origin}/api/auth/google/callback`;
    const target = new URL(GOOGLE_AUTH);
    target.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
    target.searchParams.set("redirect_uri", redirectUri);
    target.searchParams.set("response_type", "code");
    target.searchParams.set("scope", "openid email profile");
    target.searchParams.set("state", state);
    target.searchParams.set("return_to", returnTo);
    return new Response(null, {
      status: 302,
      headers: {
        Location: target.toString(),
        "Set-Cookie": `srv_oauth_state=${encodeURIComponent(state)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (path === "/api/auth/google/callback" && request.method === "GET") {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      return notConnected(request, "google_not_connected", "Sign-in is not connected yet", "Google sign-in has not been set up for this site yet.");
    }
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const cookieState = getCookie(request, "srv_oauth_state");
    const returnTo = url.searchParams.get("return_to") || "/";
    const safeReturn = returnTo.startsWith("/") ? returnTo : "/";
    if (!code || !state || !cookieState || !safeEqualHex(state, cookieState)) {
      return errorPage(request, 400, "invalid_state", "Sign-in could not be verified", "The sign-in link was opened directly or has expired. Go back and press Sign in again.");
    }
    const tokenResponse = await fetch(GOOGLE_TOKEN, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${url.origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    if (!tokenResponse.ok) {
      return errorPage(request, 502, "token_exchange_failed", "Sign-in failed", "Google did not confirm the sign-in. Go back and try again in a moment.");
    }
    const tokens = await tokenResponse.json();
    const infoResponse = await fetch(GOOGLE_USERINFO, {
      headers: { authorization: `Bearer ${tokens.access_token}` },
    });
    if (!infoResponse.ok) {
      return errorPage(request, 502, "profile_fetch_failed", "Sign-in failed", "Google confirmed the sign-in but the profile could not be read. Try again in a moment.");
    }
    const profile = await infoResponse.json();
    const token = randomHex(32);
    const now = Date.now();
    await env.DB.prepare(
      "INSERT INTO sessions (token, google_sub, email, email_verified, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)"
    )
      .bind(await sha256Hex(token), String(profile.sub), String(profile.email || ""), profile.email_verified ? 1 : 0, now, now + 30 * 24 * 60 * 60 * 1000)
      .run();
    return new Response(null, {
      status: 302,
      headers: {
        Location: safeReturn,
        "Set-Cookie": sessionCookie(token),
        "Cache-Control": "no-store",
      },
    });
  }

  if (path === "/api/auth/me" && request.method === "GET") {
    if (!rateLimit("auth-me:" + visitorKey(request), 60, 60000)) return json({ error: "rate_limited" }, 429);
    if (!env.GOOGLE_CLIENT_ID) return json({ error: "google_not_connected", user: null }, 503);
    const user = await currentUser(env, request);
    if (!user) return json({ user: null });
    return json({
      user: {
        sub: user.google_sub,
        email: user.email,
        emailVerified: !!user.email_verified,
        tier: await tierOf(env, user.google_sub),
      },
    });
  }

  if (path === "/api/auth/logout" && request.method === "POST") {
    if (!rateLimit("auth-out:" + visitorKey(request), 20, 60000)) return json({ error: "rate_limited" }, 429);
    const token = getCookie(request, "srv_session");
    if (token && env.DB) {
      await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(await sha256Hex(token)).run();
    }
    return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie() });
  }

  return json({ error: "not_found" }, 404);
}
