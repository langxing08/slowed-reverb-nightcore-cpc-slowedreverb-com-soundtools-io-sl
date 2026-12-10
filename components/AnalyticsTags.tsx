"use client";

// The owner's analytics tags (owner-accounts.md): one component in the root
// layout, rendered on the production build only (NEXT_PUBLIC_BUILD_ENV=production)
// — a preview or dev build never loads a third-party measurement script.
//
// It renders nothing; on mount it reads lib/site-config.json's analyticsTags
// (Shipsite keeps that current from the owner's settings, so a later id
// change needs no code change here) and appends each vendor's tag to
// document.head. Every vendor's bootstrap is ordinary code in this effect —
// never inline script text — and the only addresses named are the vendors'
// own loader URLs below.
import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

const isProductionBuild = process.env.NEXT_PUBLIC_BUILD_ENV === "production";

export default function AnalyticsTags() {
  useEffect(() => {
    if (!isProductionBuild) return;
    const tags = siteConfig.analyticsTags;
    if (!tags) return;

    // Append each tag once, even if the effect runs twice (strict mode).
    const loaded = new Set(
      Array.from(document.head.querySelectorAll("script[data-analytics]")).map(
        (element) => element.getAttribute("data-analytics") ?? "",
      ),
    );
    const addScript = (key: string, src: string, attrs: Record<string, string> = {}) => {
      if (loaded.has(key)) return;
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.setAttribute("data-analytics", key);
      for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
      document.head.appendChild(script);
      loaded.add(key);
    };

    // GA4 (gtag.js).
    if (tags.ga4) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag() {
        window.dataLayer?.push(arguments);
      };
      window.gtag("js", new Date());
      window.gtag("config", tags.ga4);
      addScript("ga4", `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    // Microsoft Clarity.
    if (tags.clarity) {
      if (!window.clarity) {
        const clarity = function clarity(...args: unknown[]) {
          clarity.q = clarity.q || [];
          clarity.q.push(args);
        };
        clarity.q = [];
        window.clarity = clarity;
      }
      addScript("clarity", `https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    // Google Tag Manager.
    if (tags.gtm) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      addScript("gtm", `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    // Cloudflare Web Analytics.
    if (tags.cloudflare) {
      addScript("cloudflare", "https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible (self-hosted; src and domain come from the config).
    if (tags.plausible?.src) {
      const attrs: Record<string, string> = {};
      if (tags.plausible.domain) attrs["data-domain"] = tags.plausible.domain;
      addScript("plausible", tags.plausible.src, attrs);
    }
  }, []);

  return null;
}
