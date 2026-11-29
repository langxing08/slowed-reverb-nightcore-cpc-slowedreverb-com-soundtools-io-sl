// The site's own measurement helper — the one helper the whole site uses,
// reported three ways (plan: owner-accounts.md, "Events"):
//   1. pushed to window.__shipsiteEvents on preview and production,
//   2. forwarded to every analytics platform the page loads (production only;
//      none are configured today, the globals are simply absent then),
//   3. POSTed to this site's Worker at /api/_site/events, which keeps it in the
//      D1 database bound as DB (table shipsite_events) on preview and production.
// Events: page_view, task_start, task_complete, export (checkout and purchase
// join when the site starts selling). Fired at the moment they happen, never
// on page load except page_view itself.

export type SiteEventName =
  | "page_view"
  | "task_start"
  | "task_complete"
  | "export"
  | "checkout"
  | "purchase";

declare global {
  interface Window {
    __shipsiteEvents?: { name: string; path: string; at: string }[];
    gtag?: (...args: unknown[]) => void;
    plausible?: (name: string, options?: { props?: Record<string, unknown> }) => void;
    clarity?: (...args: unknown[]) => void;
  }
}

const ENDPOINT = "/api/_site/events";
const ENTRANCE_TAB_KEY = "srv:entrance-tab";
const FIRST_VISIT_DAY_KEY = "srv:first-visit-day";

function isProductionBuild(): boolean {
  return process.env.NEXT_PUBLIC_BUILD_ENV === "production";
}

export function trackEvent(
  name: SiteEventName,
  props: Record<string, string | number | boolean> = {},
): void {
  if (typeof window === "undefined") return;
  const path = window.location.pathname;
  const at = new Date().toISOString();
  window.__shipsiteEvents = window.__shipsiteEvents ?? [];
  window.__shipsiteEvents.push({ name, path, at });
  try {
    const payload = JSON.stringify({ name, path, props });
    const blob = new Blob([payload], { type: "application/json" });
    if (typeof navigator !== "undefined" && navigator.sendBeacon) {
      navigator.sendBeacon(ENDPOINT, blob);
    } else {
      void fetch(ENDPOINT, {
        method: "POST",
        body: payload,
        keepalive: true,
        headers: { "Content-Type": "application/json" },
      });
    }
  } catch {
    // Measurement must never break the tool.
  }
  if (!isProductionBuild()) return;
  try {
    window.gtag?.("event", name, props);
  } catch {}
  try {
    window.plausible?.(name, { props });
  } catch {}
  try {
    window.clarity?.("event", name);
    window.clarity?.("set", "funnel_step", name);
  } catch {}
}

// page_view on every page view. {entrance: true, returning} on the first view
// of the tab or when the referrer is another host; returning reads a
// first-visit date kept in localStorage (a date, never an id). No returning
// flag on the tab's later views.
export function trackPageView(): void {
  if (typeof window === "undefined") return;
  let entrance = false;
  try {
    const refHost = document.referrer ? new URL(document.referrer).host : "";
    if (refHost && refHost !== window.location.host) entrance = true;
    if (sessionStorage.getItem(ENTRANCE_TAB_KEY) === null) {
      entrance = true;
      sessionStorage.setItem(ENTRANCE_TAB_KEY, "1");
    }
  } catch {
    entrance = true;
  }
  const props: Record<string, string | number | boolean> = {};
  if (entrance) {
    let returning = false;
    try {
      const today = new Date().toISOString().slice(0, 10);
      const first = localStorage.getItem(FIRST_VISIT_DAY_KEY);
      if (first === null) {
        localStorage.setItem(FIRST_VISIT_DAY_KEY, today);
      } else if (first !== today) {
        returning = true;
      }
    } catch {
      returning = false;
    }
    props.entrance = true;
    props.returning = returning;
  }
  trackEvent("page_view", props);
}
