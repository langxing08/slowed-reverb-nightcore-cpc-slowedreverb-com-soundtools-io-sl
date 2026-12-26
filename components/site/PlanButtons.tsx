"use client";

// The buy buttons on /pricing/. The static page ships the real checkout
// links (GET /api/pay/checkout?plan=… → 302 to the provider's hosted
// checkout); after hydration this component reads /api/pay/plan and
// replaces any plan the Worker cannot charge yet with a disabled
// "coming soon" control — a paid action is never left active when the
// product behind it is missing.

import { useEffect, useState } from "react";

const PRO_BENEFITS = [
  "Everything in Free — the same watermark-free MP3 and WAV exports",
  "Batch export queue: up to 20 files per job, one-click ZIP download",
  "Cloud preset sync across your devices",
];

const PAID_PLANS = [
  {
    id: "pro",
    name: "Pro",
    price: "$4/month",
    note: "Cancel any time.",
    benefits: PRO_BENEFITS,
  },
  {
    id: "pro-annual",
    name: "Pro yearly",
    price: "$40/year",
    note: "Save 17% against paying monthly.",
    benefits: PRO_BENEFITS,
  },
  {
    id: "pro-lifetime",
    name: "Pro Lifetime",
    price: "$39 one-time",
    note: "One payment, never renews.",
    benefits: PRO_BENEFITS,
  },
];

export function PlanButtons() {
  const [ready, setReady] = useState<Record<string, boolean> | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/pay/plan")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ready?: Record<string, boolean> } | null) => {
        if (alive && data && data.ready) setReady(data.ready);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  return (
    <ul className="items-grid">
      {PAID_PLANS.map((plan) => {
        const unavailable = ready ? ready[plan.id] === false : false;
        return (
          <li className="item-card" key={plan.id}>
            <h3>{plan.name}</h3>
            <p>
              <strong>{plan.price}</strong>
            </p>
            <ul>
              {plan.benefits.map((benefit) => (
                <li key={benefit}>{benefit}</li>
              ))}
            </ul>
            <p>{plan.note}</p>
            {unavailable ? (
              <button type="button" className="btn btn-secondary" disabled>
                Coming soon
              </button>
            ) : (
              <a className="btn btn-primary" href={`/api/pay/checkout?plan=${plan.id}`}>
                Buy {plan.name}
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
