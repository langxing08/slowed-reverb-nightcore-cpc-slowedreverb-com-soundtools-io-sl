"use client";

// The site's measurement. Shipsite keeps the owner's analytics tags current in
// lib/site-config.json (analyticsTags); this component reads them at run time
// and appends each configured vendor tag to <head>. It renders nothing.
// Microsoft Clarity (the owner's behavioral analytics, orq_r1d5ki5p16) loads on
// every build, so it also reports from the preview QA measures; the other
// vendor tags stay production-only, gated on the same NEXT_PUBLIC_BUILD_ENV
// switch isPreviewDeployment() uses, so preview and QA traffic never reaches
// them (Google Tag Manager, Google Analytics 4, Cloudflare Web Analytics and
// Plausible). Each tag loads only when its key is present. Every URL written here is one of the
// vendor bootstrap addresses; the Plausible src comes from the config,
// never from this file. The production CSP allows these hosts through
// scripts/csp-script-hosts.mjs.
import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type AnalyticsWindow = {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  gtm?: (...args: unknown[]) => void;
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
};

export default function AnalyticsTags() {
  useEffect(() => {
    const tags = siteConfig.analyticsTags;
    if (!tags) return;
    const productionOnly = process.env.NEXT_PUBLIC_BUILD_ENV !== "production";

    const head = document.head;
    const marker = "data-analytics-tag";
    const loaded = new Set(
      Array.from(head.querySelectorAll<HTMLScriptElement>(`script[${marker}]`)).map((s) =>
        s.getAttribute(marker),
      ),
    );
    const append = (
      key: string,
      attrs: { src: string; async?: boolean; defer?: boolean; data?: [string, string] },
    ) => {
      if (loaded.has(key)) return;
      const script = document.createElement("script");
      script.src = attrs.src;
      if (attrs.async) script.async = true;
      if (attrs.defer) script.defer = true;
      if (attrs.data) script.setAttribute(attrs.data[0], attrs.data[1]);
      script.setAttribute(marker, key);
      head.appendChild(script);
    };

    // Google Analytics 4: the gtag.js bootstrap as ordinary code, then its
    // loader script. Production builds only (see above).
    if (tags.ga4 && !productionOnly) {
      const id = tags.ga4;
      const win = window as AnalyticsWindow;
      win.dataLayer = win.dataLayer || [];
      win.gtag = function gtag() {
        win.dataLayer!.push(arguments);
      };
      win.gtag("js", new Date());
      win.gtag("config", id);
      append("ga4", {
        src: `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`,
        async: true,
      });
    }

    // Google Tag Manager: the standard gtm.js bootstrap. Shares the dataLayer
    // a gtag.js bootstrap already created, so both can run side by side.
    // Production builds only (see above).
    if (tags.gtm && !productionOnly) {
      const id = tags.gtm;
      const win = window as AnalyticsWindow;
      win.dataLayer = win.dataLayer || [];
      win.gtm =
        win.gtm ||
        function gtm() {
          win.dataLayer!.push(arguments);
        };
      win.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      append("gtm", {
        src: `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`,
        async: true,
      });
    }

    // Microsoft Clarity.
    if (tags.clarity) {
      const id = tags.clarity;
      const win = window as AnalyticsWindow;
      win.clarity =
        win.clarity ||
        function clarity() {
          (win.clarity!.q = win.clarity!.q || []).push(arguments);
        };
      append("clarity", {
        src: `https://www.clarity.ms/tag/${encodeURIComponent(id)}`,
        async: true,
      });
    }

    // Cloudflare Web Analytics. Production builds only.
    if (tags.cloudflare && !productionOnly) {
      append("cloudflare", {
        src: "https://static.cloudflareinsights.com/beacon.min.js",
        defer: true,
        data: ["data-cf-beacon", JSON.stringify({ token: tags.cloudflare })],
      });
    }

    // Plausible: both the src and the site domain come from the config.
    // Production builds only.
    if (tags.plausible?.src && !productionOnly) {
      append("plausible", {
        src: tags.plausible.src,
        defer: true,
        data: ["data-domain", tags.plausible.domain ?? window.location.hostname],
      });
    }
  }, []);

  return null;
}
