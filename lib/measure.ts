// The site's measurement (owner-accounts.md, "Events"): one helper the whole
// site uses. This site runs in "aggregate" mode (lib/site-config.json
// runtimePrivacy.analytics), so events carry no visitor id and nothing is
// kept in the browser — an event lives in this page's memory until it is
// sent, then only an anonymous count is stored.
type EventProps = Record<string, string | number | boolean | undefined>;

declare global {
  interface Window {
    __shipsiteEvents?: { name: string; path: string; at: string; props: EventProps }[];
    __shipsiteFunnel?: FunnelState;
    gtag?: (...args: unknown[]) => void;
    plausible?: (event: string, options?: { props?: EventProps }) => void;
    clarity?: (...args: unknown[]) => void;
  }
}

export function reportEvent(name: string, props: EventProps = {}): void {
  if (typeof window === "undefined") return;
  const path = window.location.pathname;
  // 1. The page's own in-memory event log (preview and production).
  window.__shipsiteEvents = window.__shipsiteEvents || [];
  window.__shipsiteEvents.push({ name, path, at: new Date().toISOString(), props });
  // 2. Every analytics platform the page loads (production only — the tags
  //    themselves are loaded by the production build alone).
  try {
    window.gtag?.("event", name, props);
    window.plausible?.(name, { props });
    if (window.clarity) {
      window.clarity("event", name);
      window.clarity("set", "funnel_step", name);
    }
  } catch {
    // Telemetry must never break the page.
  }
  // 3. The site's own Worker stores the row (preview and production).
  try {
    const blob = new Blob([JSON.stringify({ name, path, props })], { type: "application/json" });
    if (typeof navigator.sendBeacon === "function" && navigator.sendBeacon("/api/_site/events", blob)) {
      return;
    }
    void fetch("/api/_site/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: blob,
      keepalive: true,
    })
      .then((r) => {
        if (r.body) void r.body.cancel().catch(() => undefined);
      })
      .catch(() => undefined);
  } catch {
    // Telemetry must never break the page.
  }
}

// --- The selling funnel (owner-accounts.md, "Events": selling-funnel.v1) ---
// The steps a visitor walks when the site sells: visit → tool_start →
// result → paywall_shown → cta_click → checkout_started → purchase →
// first_paid_use. paywall_shown and cta_click are marked, not hand-coded:
// a paywall surface carries data-shipsite-paywall, its paid button or link
// carries data-shipsite-cta, and each names data-shipsite-moment (wait,
// limit, result, export, return, page), data-shipsite-offer and, when a
// variant applies, data-shipsite-variant. The delegate below is the plan's
// own function, copied exactly — its moment list and its checks are the
// ones QA judges with (a moment added there is still refused); the type
// annotations are TypeScript-only. It reports paywall_shown and cta_click
// with {moment, offer_id, variant, ref} and puts
// ?sfr=<ref>&offer=…&variant=…&moment=… on every same-origin
// data-shipsite-cta link, which the checkout route reads the day checkout
// ships. The ref is 16 random hex characters made per page load and kept
// in memory only — aggregate mode keeps no visitor id.
type FunnelState = {
  version: string;
  ref: string;
  events: { name: string; props: EventProps; at: string }[];
};
type FunnelTrack = (name: string, props: EventProps) => void;

export function installShipsiteFunnel(track: FunnelTrack): FunnelState | null {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  if (window.__shipsiteFunnel) return window.__shipsiteFunnel;
  var MOMENTS = ["wait","limit","result","export","return","page"];
  var TAG = /^[a-z0-9][a-z0-9_.-]{0,39}$/i;
  var VARIANT = /^(?:[a-z0-9][a-z0-9_.-]{0,39}|[a-z][a-z0-9_]{2,15}:[a-z][a-z0-9_]{0,7}(?:,[a-z][a-z0-9_]{2,15}:[a-z][a-z0-9_]{0,7})*)$/;
  var ref = Array.from(crypto.getRandomValues(new Uint8Array(8)), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  var state: FunnelState = { version: "selling-funnel.v1", ref: ref, events: [] };
  window.__shipsiteFunnel = state;
  function own(el: Element) {
    var out: Record<string, string> = {};
    var moment = el.getAttribute("data-shipsite-moment");
    if (moment && MOMENTS.indexOf(moment) >= 0) out.moment = moment;
    var offer = el.getAttribute("data-shipsite-offer");
    if (offer && TAG.test(offer)) out.offer_id = offer;
    var variant = el.getAttribute("data-shipsite-variant");
    if (variant && variant.length <= 80 && VARIANT.test(variant)) out.variant = variant;
    return out;
  }
  function tagsOf(el: Element) {
    var out = own(el);
    var wall = el.closest("[data-shipsite-paywall]");
    if (wall && wall !== el) { var w = own(wall); for (var key in w) if (!(key in out)) out[key] = w[key]; }
    return out;
  }
  function report(name: string, props: EventProps) {
    var body = Object.assign({}, props, { ref: ref });
    state.events.push({ name: name, props: body, at: new Date().toISOString() });
    try { track(name, body); } catch (e) {}
  }
  function decorate(a: Element | null) {
    // The plan's guard ("no a, no getAttribute, no href"), split so
    // TypeScript narrows `a` and reads the attribute once; the same check.
    if (!a || !a.getAttribute) return;
    var raw = a.getAttribute("href");
    if (!raw) return;
    try {
      var url = new URL(raw, location.href);
      if (url.origin !== location.origin) return;
      var t = tagsOf(a);
      url.searchParams.set("sfr", ref);
      if (t.offer_id) url.searchParams.set("offer", t.offer_id);
      if (t.variant) url.searchParams.set("variant", t.variant);
      if (t.moment) url.searchParams.set("moment", t.moment);
      var next = url.pathname + url.search + url.hash;
      if (a.getAttribute("href") !== next) a.setAttribute("href", next);
    } catch (e) {}
  }
  function shown(el: Element) {
    if (el.closest("[hidden]") || el.closest("[aria-hidden=true]")) return false;
    var r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return false;
    var s = getComputedStyle(el);
    return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity || 1) > 0;
  }
  var showing = new WeakSet();
  function scan() {
    document.querySelectorAll("[data-shipsite-paywall]").forEach(function (el) {
      var now = shown(el);
      if (now && !showing.has(el)) { showing.add(el); report("paywall_shown", tagsOf(el)); }
      else if (!now && showing.has(el)) showing.delete(el);
    });
    document.querySelectorAll("a[data-shipsite-cta]").forEach(decorate);
  }
  document.addEventListener("click", function (event: any) {
    var el = event.target && event.target.closest ? event.target.closest("[data-shipsite-cta]") : null;
    if (!el) return;
    var a = el.closest("a[href]");
    if (a) decorate(a);
    report("cta_click", tagsOf(el));
  }, true);
  var pending = false;
  function later() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { pending = false; scan(); });
  }
  new MutationObserver(later).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "class", "style", "open", "data-state", "aria-hidden"] });
  // A card that fades or grows in becomes visible after its last mutation: read it again when the motion ends.
  document.addEventListener("transitionend", later, true);
  document.addEventListener("animationend", later, true);
  window.addEventListener("load", later);
  scan();
  return state;
}

// first_paid_use (owner-accounts.md, "Events"): the first time a buyer's
// paid plan is used — the first paid run, the first paid download — once
// per buyer, from the page, with {plan_id}. No plan is on sale yet (the
// pricing contract holds sales), so /api/pay/entitlement does not exist
// and this hook stays silent on its 404: it starts working the day the
// entitlements round ships that endpoint — no build flag to remember,
// because a round that records purchases cannot land without it. From
// then on the endpoint answers with the plan the buyer holds until the
// buyer's first use has been recorded on it (the page keeps nothing in
// aggregate mode, so "once per buyer" is the endpoint's side); the tool
// asks when a result lands — the use a buyer makes — and reports the
// step once per document per plan.
const firstPaidUseThisDocument = new Set<string>();
export async function maybeReportFirstPaidUse(): Promise<void> {
  if (typeof window === "undefined") return;
  let planId = "";
  try {
    const r = await fetch("/api/pay/entitlement", { headers: { accept: "application/json" } });
    if (!r.ok) return;
    const body = (await r.json()) as { plan?: unknown; first_use_recorded?: unknown };
    if (typeof body?.plan !== "string" || !body.plan) return;
    if (body.first_use_recorded === true) return;
    planId = body.plan;
  } catch {
    return;
  }
  if (firstPaidUseThisDocument.has(planId)) return;
  firstPaidUseThisDocument.add(planId);
  reportEvent("first_paid_use", { plan_id: planId });
}
