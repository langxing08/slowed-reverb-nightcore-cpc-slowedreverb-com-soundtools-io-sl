// The site's measurement (owner-accounts.md, "Events"): one helper the whole
// site uses. This site runs in "aggregate" mode (lib/site-config.json
// runtimePrivacy.analytics), so events carry no visitor id and nothing is
// kept in the browser — an event lives in this page's memory until it is
// sent, then only an anonymous count is stored.
type EventProps = Record<string, string | number | boolean | undefined>;
type FunnelEvent = { name: string; props: EventProps; at: string };
type ShipsiteFunnelState = { version: string; ref: string; events: FunnelEvent[] };

declare global {
  interface Window {
    __shipsiteEvents?: { name: string; path: string; at: string; props: EventProps }[];
    __shipsiteFunnel?: ShipsiteFunnelState;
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

// The selling funnel's one delegate (owner-accounts.md, "The selling funnel"):
// paywall_shown and cta_click come only from a real paid choice the page
// actually renders — an element carrying data-shipsite-paywall (with
// data-shipsite-moment, data-shipsite-offer and, while an experiment runs,
// data-shipsite-variant) or a control carrying data-shipsite-cta — never
// hand-coded. While the site is free-only there is no such element, so
// neither event fires (and first_paint fires only if a genuine first-paint
// paid element is ever rendered). Copied from owner-accounts.md; its moment
// list is extended with this site's funnel moments (after_export,
// first_paint) so a card tagged with either set is read. Its checks are
// the ones QA judges with.
function installShipsiteFunnel(track: (name: string, props: EventProps) => void): ShipsiteFunnelState | null {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  if (window.__shipsiteFunnel) return window.__shipsiteFunnel;
  // The plan's moments plus the paid-card moments this site's funnel names
  // (wait | after_export | limit | first_paint): a card's own attribute wins.
  var MOMENTS = ["wait","limit","result","export","return","page","after_export","first_paint"];
  var TAG = /^[a-z0-9][a-z0-9_.-]{0,39}$/i;
  var VARIANT = /^(?:[a-z0-9][a-z0-9_.-]{0,39}|[a-z][a-z0-9_]{2,15}:[a-z][a-z0-9_]{0,7}(?:,[a-z][a-z0-9_]{2,15}:[a-z][a-z0-9_]{0,7})*)$/;
  var ref = Array.from(crypto.getRandomValues(new Uint8Array(8)), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  var state: ShipsiteFunnelState = { version: "selling-funnel.v1", ref: ref, events: [] };
  window.__shipsiteFunnel = state;
  function own(el: Element): Record<string, string> {
    var out: Record<string, string> = {};
    var moment = el.getAttribute("data-shipsite-moment");
    if (moment && MOMENTS.indexOf(moment) >= 0) out.moment = moment;
    var offer = el.getAttribute("data-shipsite-offer");
    if (offer && TAG.test(offer)) out.offer_id = offer;
    var variant = el.getAttribute("data-shipsite-variant");
    if (variant && variant.length <= 80 && VARIANT.test(variant)) out.variant = variant;
    return out;
  }
  function tagsOf(el: Element): Record<string, string> {
    var out = own(el);
    var wall = el.closest("[data-shipsite-paywall]");
    if (wall && wall !== el) { var w = own(wall); for (var key in w) if (!(key in out)) out[key] = w[key]; }
    return out;
  }
  function report(name: string, props: EventProps) {
    var body: EventProps = Object.assign({}, props, { ref: ref });
    state.events.push({ name: name, props: body, at: new Date().toISOString() });
    try { track(name, body); } catch { /* Telemetry must never break the page. */ }
  }
  function decorate(a: Element) {
    var href = a.getAttribute("href");
    if (!a || !a.getAttribute || !href) return;
    try {
      var url = new URL(href, location.href);
      if (url.origin !== location.origin) return;
      var t = tagsOf(a);
      url.searchParams.set("sfr", ref);
      if (t.offer_id) url.searchParams.set("offer", t.offer_id);
      if (t.variant) url.searchParams.set("variant", t.variant);
      if (t.moment) url.searchParams.set("moment", t.moment);
      var next = url.pathname + url.search + url.hash;
      if (href !== next) a.setAttribute("href", next);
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
  document.addEventListener("click", function (event: Event) {
    var target = event.target instanceof Element ? event.target : null;
    var el = target ? target.closest("[data-shipsite-cta]") : null;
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

// Installed once per page load, beside the helper, on every page that loads
// this module in the browser (PageView mounts it in the root layout). The
// guard inside keeps it to one install however many pages the visit opens.
if (typeof window !== "undefined") {
  installShipsiteFunnel(reportEvent);
}
