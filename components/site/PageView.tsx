"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { reportEvent } from "@/lib/measure";

// page_view on every page view (owner-accounts.md, "Events"), in aggregate
// mode: no visitor id, nothing kept. entrance: true when the view opens a
// visit — the referrer is empty or another host, the page was not reloaded,
// and it is this document's first view (a client-side navigation to another
// page of this site is the same visit).
let viewedThisDocument = false;

export default function PageView() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname) return;
    let entrance = false;
    try {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      let fromSameHost = false;
      if (document.referrer) {
        try {
          fromSameHost = new URL(document.referrer).host === window.location.host;
        } catch {
          fromSameHost = false;
        }
      }
      entrance = (!document.referrer || !fromSameHost) && nav?.type !== "reload" && !viewedThisDocument;
    } catch {
      entrance = !viewedThisDocument;
    }
    viewedThisDocument = true;
    reportEvent("page_view", entrance ? { entrance: true } : {});
  }, [pathname]);

  return null;
}
