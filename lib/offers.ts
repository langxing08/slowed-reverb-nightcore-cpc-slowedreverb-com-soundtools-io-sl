// The paywall moments' offer source: the pricing contract's entry offer.
//
// The contract (pricing.md) sells Pro: $4/month, $40/year, or a $39
// lifetime one-time. The free tier keeps the whole core job: slow, reverb,
// bass, fades, export, no watermark, unlimited exports. Pro adds
// pitch-preserving slow, the Half-time Drop transition and the 20-file
// batch, unlocked by the signed-in account's plan (done-criteria D07 — the
// plan travels with the account; the old licence key is gone).
//
// This file is the one place the offer's identity lives (id, tier, checkout
// href). Its words come from lib/ui-strings.ts; its numbers from the
// contract. If the pricing contract ever sells nothing again, entryOffer
// returns null and every standard card renders nothing — no invented price.
import type { PaywallOffer } from "@/components/Paywall";
import { uiStringsFor } from "@/lib/ui-strings";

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

const t = uiStringsFor("en");

// The entry offer the pricing contract gives: Pro monthly at $4/month. Every
// paid call to action leads with this one and goes straight to its checkout;
// the annual tier ($40/year) stays on the pricing page as the comparison.
const ENTRY: PaywallOffer = {
  id: "pro-monthly",
  tierId: "pro",
  button: t.offerButton,
  terms: t.offerTerms,
  href: "/api/pay/checkout?plan=pro",
};

function card(title: string, bullets: readonly string[], workaround: string): EntryOfferCard {
  return { offer: ENTRY, title, bullets, workaround };
}

// The result-moment card, mounted right after task_complete's success state.
export function entryOffer(tool: string): EntryOfferCard | null {
  void tool;
  return card(t.offerResultTitle, t.offerResultBullets, t.offerResultWorkaround);
}

// The card when the free path meets the pitch-preserve switch (moment: export).
export function pitchOffer(tool: string): EntryOfferCard | null {
  void tool;
  return card(t.offerExportTitle, t.offerExportBullets, t.offerExportWorkaround);
}

// The card when the free path meets the batch limit (moment: result, at the
// batch entry itself — it replaces the after-result card for that moment).
export function batchOffer(tool: string): EntryOfferCard | null {
  void tool;
  return card(t.offerBatchTitle, t.offerBatchBullets, t.offerBatchWorkaround);
}
