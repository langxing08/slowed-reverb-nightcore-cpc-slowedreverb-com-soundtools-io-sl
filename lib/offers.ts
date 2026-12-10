// The paywall moments' offer source: the pricing contract's entry offer.
//
// The contract (the approved pricing) sells no plans while the site launches
// free first — the tool is entirely free, the browser does all the work, and
// there is no paid tier to name. So the entry offer is null today and every
// standard card (components/Paywall.tsx's OfferCard, WaitCompare, LimitCard)
// renders nothing: no checkout control, no /api/pay link, no invented price.
//
// When payments open, this is the one file to change: return the contract's
// entry offer (its id, tier id, button words with the real price, terms line
// and /api/pay/checkout href) with the card's words, and the result-moment
// card registered on every tool route (moment="result", mounted right after
// task_complete's success state) goes live unchanged — one card, one offer,
// the standard components, never a hand-built paywall.
import type { PaywallOffer } from "@/components/Paywall";

export type EntryOfferCard = {
  /** The entry offer, every field from the pricing contract. */
  offer: PaywallOffer;
  /** The pain just met or the value just felt, in one line (the card's title). */
  title: string;
  /** What the plan adds, from the contract's entitlements: two or three. */
  bullets: readonly string[];
  /** The free path that still works, one secondary line (optional). */
  workaround?: string | null;
};

export function entryOffer(tool: string): EntryOfferCard | null {
  // Free-first launch: no tier to sell, so no offer. `tool` is the id of the
  // surface the offer would be shown on (slowed-reverb-maker, …) — a paid
  // tier would carry the same entry offer on every surface.
  void tool;
  return null;
}
