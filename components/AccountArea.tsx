"use client";

// The header's account area (Shipsite's starter; the site's engineer owns the file once it is in the tree).
// Owner, 2026-12-04 (bpmfinderonline.com): "Sign-in usually sits at the top right, isn't it? I signed in successfully
// and nothing changed." Render <AccountArea /> at the header's right end, after the nav links, and
// <AccountArea layout="list" /> in the phone menu. Its look is the site's: the CSS variables its globals.css defines
// (--accent, --on-accent, --surface, --text, --text-muted, --line, --radius, --radius-control); every word is a prop.
//
//   - Signed out: one "Sign in" control (data-shipsite-google-login), a link to
//     /api/auth/google/start?returnTo=<this page>, in every signed-out state (loading, not ready, no answer):
//     no disabled or coming-soon placeholder — dead clicks (Clarity 2026-12-20); if sign-in is truly unavailable
//     the Worker route itself explains it.
//   - Signed in: the avatar (the Google picture, else the initial) and the name or the email before the @
//     (data-shipsite-account), opening a menu: the plan, Manage subscription (/api/pay/portal) for a subscriber or
//     Upgrade (/pricing/) on the free plan, and Sign out (POST /api/auth/logout, data-shipsite-sign-out).
//   - Purchased state (2026-12): when the account plan (/api/auth/me) or the device's cached licence
//     (sr_licence) says Pro, a visible "Pro 已激活 / Pro active" pill with a key-recovery link into
//     /api/pay/portal sits on the header row (the tool panels render the same badge) — never folded
//     into the closed menu, so a returning buyer sees it without a click. localStorage is only ever a cache.
//   - The state is read from GET /api/auth/me on every page load and on pageshow (a page restored by Back), so the page
//     the Google sign-in returns to shows the account at once, with no manual refresh. /api/auth/me is asked only
//     while the readable shipsite_session_hint cookie says a session is stored: a signed-out visit logs no 401.
//
// The Worker's side (read_plan("owner-accounts.md"), sign-in): GET /api/auth/me answers
// {"signedIn": true, "user": {"email", "name", "picture"}, "plan": "<tier id>"|"free", "subscription": true|false}
// for a session, 401 without one; POST /api/auth/logout ends it and clears both cookies.

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";

export type AccountUser = { email: string; name: string | null; picture: string | null };
export type Account =
  | { status: "loading" }
  | { status: "signed-out"; signInReady: boolean; licence?: string | null }
  | { status: "signed-in"; user: AccountUser; plan: string; subscription: boolean; licence?: string | null };

// The purchased licence, cached on this device under this key by the payment
// return (the server side — orders, key recovery — is the Worker's pay portal;
// lib/paid-recovery.mjs governs the paid-task resume). A cache only: the
// account plan from /api/auth/me is the other source, and isProActive accepts
// either, so the badge never depends on localStorage alone.
const LICENCE_KEY = "sr_licence";

/** The licence key cached on this device (sr_licence), or null. Defensive:
 *  the stored value may be the plain key or a JSON record ({key, plan, orderId}). */
function readLicenceKey(): string | null {
  if (typeof window === "undefined") return null;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(LICENCE_KEY);
  } catch {
    return null; // storage blocked (private mode) — the plan source still works
  }
  if (!raw) return null;
  const text = raw.trim();
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as unknown;
    if (parsed && typeof parsed === "object") {
      const record = parsed as Record<string, unknown>;
      const key = record.key ?? record.licence ?? record.license;
      return typeof key === "string" && key.trim() ? key.trim() : null;
    }
  } catch {
    // not JSON — the value itself is the key
  }
  return text.length <= 200 && !/[\s<>]/.test(text) ? text : null;
}

/** Purchased/Pro state for the badge: the account plan signals a paid tier
 *  (/api/auth/me) or a licence key is cached on the device — never from
 *  localStorage alone. */
export function isProActive(account: Account): boolean {
  if (account.status === "signed-in") {
    return account.subscription || (account.plan !== "" && account.plan !== "free") || Boolean(account.licence);
  }
  return account.status === "signed-out" && Boolean(account.licence);
}

const HINT_COOKIE = "shipsite_session_hint";

let current: Account = { status: "loading" };
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();
const publish = (next: Account) => { current = next; listeners.forEach((listener) => listener()); };

function hasSessionHint(): boolean {
  return typeof document !== "undefined" && document.cookie.split(";").some((part) => part.trim().startsWith(`${HINT_COOKIE}=`));
}

function clearSessionHint(): void {
  try { document.cookie = `${HINT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`; } catch { /* no cookie access */ }
}

/** The signed-in user in an account answer, whatever its envelope ({data: …}, signedIn or authenticated). */
export function accountOf(body: unknown): { user: AccountUser; plan: string; subscription: boolean } | null {
  const outer = body && typeof body === "object" ? body as Record<string, unknown> : null;
  const data = outer && outer.data && typeof outer.data === "object" ? outer.data as Record<string, unknown> : outer;
  if (!data || data.signedIn === false || data.authenticated === false) return null;
  const raw = data.user && typeof data.user === "object" ? data.user as Record<string, unknown> : null;
  const email = String(raw?.email ?? data.email ?? "").trim();
  if (!email && !raw?.name) return null;
  const plan = String(data.plan ?? raw?.plan ?? "free").trim() || "free";
  return {
    user: { email, name: raw?.name ? String(raw.name) : null, picture: typeof raw?.picture === "string" && /^https:\/\//.test(raw.picture) ? raw.picture : null },
    plan,
    subscription: data.subscription === true || (data.subscription === undefined && plan !== "free"),
  };
}

async function readAccount(): Promise<void> {
  const readiness = fetch("/api/auth/config", { credentials: "same-origin", headers: { accept: "application/json" }, cache: "no-store" })
    .then((response) => response.ok ? response.json() : null).then((body) => Boolean(body?.sign_in_ready)).catch(() => false);
  const licence = readLicenceKey();
  if (hasSessionHint()) {
    try {
      const response = await fetch("/api/auth/me", { credentials: "same-origin", headers: { accept: "application/json" }, cache: "no-store" });
      const signedIn = response.ok ? accountOf(await response.json().catch(() => null)) : null;
      if (signedIn) { publish({ status: "signed-in", ...signedIn, licence }); return; }
      if (response.status === 401) clearSessionHint();
    } catch { /* read as signed out */ }
  }
  publish({ status: "signed-out", signInReady: await readiness, licence });
}

/** The account as last read (loading until the first read ends). */
export function accountNow(): Account {
  return current;
}

/** Reads the account again (after a sign-in or sign-out elsewhere on the page). */
export function refreshAccount(): Promise<void> {
  pending ??= readAccount().finally(() => { pending = null; });
  return pending;
}

/** Ends the session: the Worker clears its cookies, the header shows Sign in again at once. */
export async function signOut(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).then((response) => response.body?.cancel()).catch(() => undefined);
  clearSessionHint();
  publish({ status: "signed-out", signInReady: true, licence: readLicenceKey() });
}

/** The visitor's account, read once per page load and shared by every caller (the header, the phone menu, a paywall). */
export function useAccount(): Account {
  const account = useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    () => current,
    () => ({ status: "loading" }) as Account,
  );
  useEffect(() => {
    if (current.status === "loading") void refreshAccount();
    const restored = (event: PageTransitionEvent) => { if (event.persisted) void refreshAccount(); };
    window.addEventListener("pageshow", restored);
    // A licence written after the first read (another tab's storage event, or
    // the payment return's same-tab "sr-licence" notification): re-read so the
    // badge appears at once, with the account plan re-confirmed alongside it.
    const licenceChanged = (event: Event) => {
      const key = event instanceof StorageEvent ? event.key : LICENCE_KEY;
      if ((key === LICENCE_KEY || key === null) && current.status !== "loading") void refreshAccount();
    };
    window.addEventListener("storage", licenceChanged);
    window.addEventListener("sr-licence", licenceChanged);
    return () => {
      window.removeEventListener("pageshow", restored);
      window.removeEventListener("storage", licenceChanged);
      window.removeEventListener("sr-licence", licenceChanged);
    };
  }, []);
  return account;
}

export type AccountAreaLabels = {
  signIn: string;
  comingSoon: string;
  signOut: string;
  manage: string;
  /** The menu button's accessible name, e.g. "Account". */
  account: string;
  /** The plan line, e.g. (plan) => `Plan: ${plan}`; the plan id is mapped to its name by planName. */
  plan: (planName: string) => string;
};

const ENGLISH: AccountAreaLabels = {
  signIn: "Sign in", comingSoon: "Sign-in coming soon", signOut: "Sign out", manage: "Manage subscription",
  account: "Account", plan: (name) => `Plan: ${name}`,
};

export type AccountAreaProps = {
  /** "menu" (the header: a button opening a small menu) or "list" (the phone menu: every item in a column). */
  layout?: "menu" | "list";
  labels?: Partial<AccountAreaLabels>;
  /** The plan's name for its id (the pricing contract's tier names); "free" → "Free" when absent. */
  planName?: (planId: string) => string;
  portalHref?: string;
  className?: string;
};

const look: Record<string, CSSProperties> = {
  area: { position: "relative", display: "inline-flex", alignItems: "center", marginInlineStart: "auto" },
  list: { display: "grid", gap: "8px", width: "100%" },
  signIn: { display: "inline-flex", alignItems: "center", minHeight: "40px", padding: "8px 16px", border: "1px solid var(--accent, currentColor)", borderRadius: "var(--radius-control, 10px)", background: "var(--accent, transparent)", color: "var(--on-accent, inherit)", font: "inherit", fontWeight: 600, textDecoration: "none", whiteSpace: "nowrap", cursor: "pointer" },
  disabled: { opacity: 0.6, cursor: "not-allowed" },
  trigger: { display: "inline-flex", alignItems: "center", gap: "8px", minHeight: "40px", padding: "4px 10px 4px 4px", border: "1px solid var(--line, rgba(127, 127, 127, 0.35))", borderRadius: "999px", background: "transparent", color: "var(--text, inherit)", font: "inherit", cursor: "pointer", maxWidth: "220px" },
  /* Header pill (owner-approved 2026-12): the signed-in trigger hugs a 24px avatar —
     a compact pill inside the 64px header row, avatar centred by the pill's align-items.
     The menu-entry avatar stays at the 32px `avatar` size. */
  triggerCompact: { minHeight: "36px", padding: "3px 10px 3px 3px" },
  avatar: { flex: "0 0 auto", display: "inline-grid", placeItems: "center", width: "32px", height: "32px", borderRadius: "999px", overflow: "hidden", background: "var(--accent, CanvasText)", color: "var(--on-accent, Canvas)", fontWeight: 700, fontSize: "0.875rem" },
  /* The 24px header avatar: a subtle ring keeps the circle legible at the small size. */
  avatarCompact: { width: "24px", height: "24px", fontSize: "0.6875rem", boxShadow: "0 0 0 1px var(--line, rgba(127, 127, 127, 0.45))" },
  name: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  menu: { position: "absolute", insetInlineEnd: 0, top: "calc(100% + 8px)", zIndex: 50, display: "grid", gap: "2px", minWidth: "220px", padding: "8px", background: "var(--surface, Canvas)", color: "var(--text, CanvasText)", border: "1px solid var(--line, rgba(127, 127, 127, 0.35))", borderRadius: "var(--radius, 12px)", boxShadow: "0 12px 32px rgba(0, 0, 0, 0.16)" },
  meta: { margin: 0, padding: "6px 10px", fontSize: "0.875rem", color: "var(--text-muted, inherit)", overflowWrap: "anywhere" },
  item: { display: "block", width: "100%", padding: "10px", border: "none", borderRadius: "var(--radius-control, 8px)", background: "transparent", color: "var(--text, inherit)", font: "inherit", textAlign: "start", textDecoration: "none", cursor: "pointer" },
  /* The purchased-state pill (Pro 已激活 / Pro active) with its key-recovery
     link to /api/pay/portal. It rides on the row itself — never folded into
     the menu — so a returning buyer sees the purchased state without a click. */
  badge: { display: "inline-flex", alignItems: "center", gap: "8px", minHeight: "32px", padding: "3px 10px", border: "1px solid var(--accent, currentColor)", borderRadius: "999px", background: "var(--accent-soft, rgba(232, 163, 76, 0.12))", color: "var(--accent, inherit)", font: "inherit", fontSize: "0.8rem", fontWeight: 700, whiteSpace: "nowrap" },
  badgeLink: { color: "inherit", font: "inherit", fontSize: "0.8rem", fontWeight: 600, textDecoration: "underline", textUnderlineOffset: "3px", cursor: "pointer" },
};

/** The name a signed-in visitor is shown by: their name, else their email before the @. */
export function displayName(user: AccountUser): string {
  return (user.name?.trim() || user.email.split("@")[0] || user.email).slice(0, 40);
}

/** The badge's shared words (header, phone menu, tool panels). Chrome copy
 *  only — the pages' approved copy is untouched; both are overridable per use. */
export const PRO_ACTIVE_LABEL = "Pro 已激活 / Pro active";
export const PRO_RECOVER_LABEL = "找回授权码 / Recover key";

/** The visible purchased-state badge: "Pro 已激活 / Pro active" plus the
 *  licence-key recovery link into the billing portal (/api/pay/portal), where
 *  a buyer with the guest cookie or after Google sign-in sees their orders and
 *  key. Rendered on the header row by the account area and inside the tool
 *  panels; the account-plan/licence sources decide via isProActive. */
export function ProBadge({ portalHref = "/api/pay/portal", label = PRO_ACTIVE_LABEL, recoverLabel = PRO_RECOVER_LABEL, className }: { portalHref?: string; label?: string; recoverLabel?: string; className?: string }) {
  return (
    <span className={className} data-shipsite-pro-active="" style={look.badge}>
      <span>{label}</span>
      <a href={portalHref} data-shipsite-licence-recover="" style={look.badgeLink}>{recoverLabel}</a>
    </span>
  );
}

function Avatar({ user, compact = false }: { user: AccountUser; compact?: boolean }) {
  const [broken, setBroken] = useState(false);
  return (
    <span aria-hidden="true" style={compact ? { ...look.avatar, ...look.avatarCompact } : look.avatar}>
      {user.picture && !broken
        ? <img src={user.picture} alt="" width={compact ? 24 : 32} height={compact ? 24 : 32} referrerPolicy="no-referrer" onError={() => setBroken(true)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        : displayName(user).charAt(0).toUpperCase()}
    </span>
  );
}

/** The header's account area: Sign in, then the avatar and the account menu, from the visitor's account. */
export function AccountArea(props: AccountAreaProps) {
  return <AccountAreaView {...props} account={useAccount()} />;
}

/** The account area for a given account (what AccountArea renders; a page that already holds the account may use it). */
export function AccountAreaView({ account, layout = "menu", labels, planName, portalHref = "/api/pay/portal", className }: AccountAreaProps & { account: Account }) {
  const words = { ...ENGLISH, ...labels };
  const [open, setOpen] = useState(false);
  const [here, setHere] = useState("/");
  const menuId = useId();
  const root = useRef<HTMLDivElement | null>(null);
  useEffect(() => { setHere(`${window.location.pathname}${window.location.search}`); }, []);
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", escape); };
  }, [open]);
  const leave = useCallback(() => { setOpen(false); void signOut(); }, []);

  if (account.status !== "signed-in") {
    // Every signed-out state (loading, not ready, no /api/auth/config answer) renders the real
    // sign-in link: a dead, disabled control swallows clicks (Clarity 2026-12-20). If sign-in is
    // truly unavailable the Worker's /api/auth/google/start says so; the link never lies dormant.
    return (
      <div ref={root} className={className} data-shipsite-account="signed-out" style={layout === "list" ? look.list : look.area}>
        {/* A cached licence (a guest purchase): the badge shows before any
            sign-in, so the purchased state is visible straight after the
            payment return — the licence cache, with /api/auth/me as the
            plan source once they do sign in. */}
        {account.status === "signed-out" && account.licence ? <ProBadge portalHref={portalHref} /> : null}
        <a href={`/api/auth/google/start?returnTo=${encodeURIComponent(here)}`} data-shipsite-google-login="true" style={look.signIn}>{words.signIn}</a>
      </div>
    );
  }

  const { user, plan, subscription } = account;
  const shownPlan = planName?.(plan) ?? (plan === "free" ? "Free" : plan.charAt(0).toUpperCase() + plan.slice(1));
  // Visible on the row, not inside the closed menu: the acceptance's
  // "visible purchased state", sourced from the plan or the cached licence.
  const badge = isProActive(account) ? <ProBadge portalHref={portalHref} /> : null;
  const items = (
    <>
      <p style={look.meta}>{user.email}<br />{words.plan(shownPlan)}</p>
      {subscription
        ? <a href={portalHref} data-shipsite-billing-portal="true" style={look.item}>{words.manage}</a>
        : null}
      <button type="button" data-shipsite-sign-out="true" onClick={leave} style={look.item}>{words.signOut}</button>
    </>
  );
  if (layout === "list") {
    return (
      <div ref={root} className={className} data-shipsite-account="signed-in" style={look.list}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}><Avatar user={user} /><span style={look.name}>{displayName(user)}</span></span>
        {badge}
        {items}
      </div>
    );
  }
  return (
    <div ref={root} className={className} data-shipsite-account="signed-in" style={look.area}>
      {/* The pill rides on the header row, outside the menu: visible without
          a click (the acceptance's "visible purchased state"). */}
      {badge}
      <button type="button" aria-expanded={open} aria-controls={menuId} aria-label={`${words.account}: ${displayName(user)}`} onClick={() => setOpen((was) => !was)} style={{ ...look.trigger, ...look.triggerCompact }}>
        <Avatar user={user} compact />
        <span style={look.name}>{displayName(user)}</span>
      </button>
      {open ? <div id={menuId} style={look.menu}>{items}</div> : null}
    </div>
  );
}
