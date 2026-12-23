"use client";

import { pickedFilesStore } from "@/lib/pick-snapshot";

/* B1/B2 (WebKit): install the file-pick snapshot's window-capture listener
 * at this module's evaluation, not in an effect. This chunk belongs to the
 * root layout, which App Router evaluates before the page's tool chunks and
 * before SiteEvents' effect registers the platform pre-check's capture
 * listener — so the snapshot records a native picker change even though the
 * pre-check then cancels it with stopImmediatePropagation (WebKit reverts
 * the input on a cancelled change; the recording is the only copy left).
 * Renders nothing. */
pickedFilesStore();

export default function PickSnapshotGate() {
  return null;
}
