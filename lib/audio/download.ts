// One shared download hand-off for every export of the tool, WAV and MP3
// alike. WebKit (Safari, and every browser on iOS) has two rules that shape
// it:
//   1. a click fired on an anchor that is not in the document is ignored, so
//      the anchor is attached to the document before .click() and removed
//      after;
//   2. revoking a blob URL before WebKit has claimed the blob kills the
//      download outright, so no revoke ever runs near the click: a
//      superseded URL is retired on a generous delay instead. Chromium
//      tolerates an immediate revoke, which is why that once passed here
//      while Safari and iPhone visitors got nothing.
// The returned object URL is the same one the visible link in the success
// state carries, so the code-fired save and the visitor's own click deliver
// the identical file through one tested path.

const RETIRE_DELAY_MS = 60_000;

export function offerBlobDownload(
  blob: Blob,
  filename: string,
  opts: { previousUrl?: string | null; autoClick?: boolean } = {},
): string {
  const url = URL.createObjectURL(blob);
  const previous = opts.previousUrl;
  if (previous && previous !== url) {
    // Superseded file: give an in-flight click on it a generous minute
    // before its blob is freed. Never revoke the fresh URL on a timer —
    // the visitor may click the link long after the export finished.
    window.setTimeout(() => URL.revokeObjectURL(previous), RETIRE_DELAY_MS);
  }
  if (opts.autoClick !== false) {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = "noopener";
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }
  return url;
}
