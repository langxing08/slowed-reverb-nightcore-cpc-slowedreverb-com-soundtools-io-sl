// The site's measurement (owner-accounts.md, "Events"): one helper the whole
// site uses. This site runs in "aggregate" mode (lib/site-config.json
// runtimePrivacy.analytics), so events carry no visitor id and nothing is
// kept in the browser — an event lives in this page's memory until it is
// sent, then only an anonymous count is stored.
type EventProps = Record<string, string | number | boolean | undefined>;

declare global {
  interface Window {
    __shipsiteEvents?: { name: string; path: string; at: string; props: EventProps }[];
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    plausible?: (event: string, options?: { props?: EventProps }) => void;
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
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
