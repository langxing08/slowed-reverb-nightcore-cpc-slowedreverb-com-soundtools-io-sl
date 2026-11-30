// The site's own page_view sender. Every page mounts one <PageView />: it
// records the page_view the owner's data view reads (POST /api/_site/events),
// carrying entrance on the first page view of a browser tab (a sessionStorage
// flag) or when the referrer is another host, and returning when this browser
// opened the site on an earlier day. No lasting identifier is stored or sent.
"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

type SiteEvent = { name: string; path: string; at: string; props?: Record<string, unknown> };

declare global {
  interface Window {
    __shipsiteEvents?: SiteEvent[];
  }
}

function sendPageView(path: string, props: Record<string, unknown>) {
  try {
    const record: SiteEvent = { name: "page_view", path, at: new Date().toISOString(), props };
    (window.__shipsiteEvents ??= []).push(record);
    const body = JSON.stringify({ name: record.name, path: record.path, props: record.props, at: record.at });
    if (typeof navigator !== "undefined" && navigator.sendBeacon) {
      navigator.sendBeacon("/api/_site/events", new Blob([body], { type: "application/json" }));
    } else {
      void fetch("/api/_site/events", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        keepalive: true,
      });
    }
  } catch {
    // Analytics must never break the page.
  }
}

export function PageView() {
  const pathname = usePathname();

  useEffect(() => {
    const path = pathname ?? (window.location.pathname || "/");
    const today = new Date().toISOString().slice(0, 10);
    let returning = false;
    try {
      const lastDay = localStorage.getItem("shipsite-last-day");
      returning = lastDay !== null && lastDay !== today;
      localStorage.setItem("shipsite-last-day", today);
    } catch {
      // Blocked storage: no returning flag, the view still records.
    }
    let entrance = false;
    try {
      if (!sessionStorage.getItem("shipsite-tab-seen")) {
        entrance = true;
        sessionStorage.setItem("shipsite-tab-seen", "1");
        sessionStorage.setItem("shipsite-landing", path);
      }
    } catch {
      // Blocked storage: treat the view as an entrance.
      entrance = true;
    }
    let externalReferrer = false;
    try {
      externalReferrer =
        document.referrer !== "" && new URL(document.referrer).host !== window.location.host;
    } catch {
      externalReferrer = document.referrer !== "";
    }
    if (externalReferrer) entrance = true;
    sendPageView(path, { entrance, returning });
  }, [pathname]);

  return null;
}
