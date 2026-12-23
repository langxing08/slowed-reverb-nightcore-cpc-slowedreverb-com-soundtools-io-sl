"use client";

// Readiness gate for the paid plans. GET /api/pay/plan reports, per checkout
// plan, whether its Waffo product is actually up. While a plan is not ready,
// the buy control must not offer a dead link that lands on an error: the
// anchor stays in the tree (the checkout control is part of the product),
// but it is disabled, reads "Coming soon", and clicking it does nothing.
// When a plan IS ready nothing changes, so the normal funnel is untouched.

import { useEffect, useState } from "react";

type PlanTable = { ready?: Record<string, boolean> } | null;

let tablePromise: Promise<PlanTable> | null = null;

function planTable(): Promise<PlanTable> {
  if (!tablePromise) {
    tablePromise = fetch("/api/pay/plan", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<PlanTable>) : null))
      .catch(() => null);
  }
  return tablePromise;
}

/** "ready" for a checkout plan; null while unknown (unknown never blocks). */
export function usePlanReady(plan: string | undefined): boolean | null {
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    planTable().then((table) => {
      if (!alive || !table?.ready) return;
      setReady(table.ready[plan ?? ""] !== false);
    });
    return () => {
      alive = false;
    };
  }, [plan]);
  return ready;
}

/**
 * Render once per page that shows checkout anchors (the pricing page): it
 * gates every a[data-shipsite-checkout] on the page, and carries the plain
 * notice the backend hands a browser whose checkout press fails
 * (/pricing/?checkout=unavailable).
 */
export default function PlanReadiness() {
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    setUnavailable(
      new URLSearchParams(window.location.search).get("checkout") === "unavailable",
    );
    let alive = true;
    planTable().then((table) => {
      if (!alive || !table?.ready) return;
      document
        .querySelectorAll<HTMLAnchorElement>("a[data-shipsite-checkout]")
        .forEach((a) => {
          const plan = a.dataset.product;
          if (!plan || table.ready?.[plan] !== false) return;
          if (a.getAttribute("aria-disabled") === "true") return;
          a.setAttribute("aria-disabled", "true");
          a.textContent = "Coming soon";
          a.addEventListener("click", (event) => event.preventDefault());
        });
    });
    return () => {
      alive = false;
    };
  }, []);
  if (!unavailable) return null;
  return (
    <p
      role="status"
      style={{ color: "var(--text-muted, inherit)", margin: "0 0 16px" }}
    >
      Checkout is temporarily unavailable — we&apos;re on it. Every tool stays
      free in the meantime. <a href="/">Back to the tools</a>
    </p>
  );
}
