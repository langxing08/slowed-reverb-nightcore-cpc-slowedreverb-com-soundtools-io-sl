/* B1/B2 (WebKit, real-use regression): the platform's local pre-check
 * intercepts a file input's native change at window capture and cancels it
 * (stopImmediatePropagation), and WebKit answers a cancelled change by
 * reverting the input. Only a capture listener registered BEFORE the
 * pre-check's own can see the native change and record the files. The tool
 * modules are page chunks: App Router evaluates them after the shell
 * (SiteEvents) hydrates, so a tool-module listener always loses that race
 * (the tool fell back to its waiting state ~2.3 s after the pick).
 *
 * The recording therefore lives here, in one window-level WeakMap, and the
 * listener is installed by whoever imports this module first — the layout's
 * PickSnapshotGate, whose chunk evaluates before the pre-check's listener
 * is ever registered. The store is idempotent: every later import shares
 * the same map and never adds a second listener. */

export type PickedFilesStore = {
  get(input: HTMLInputElement): readonly File[] | undefined;
  has(input: HTMLInputElement): boolean;
  set(input: HTMLInputElement, files: readonly File[]): void;
  delete(input: HTMLInputElement): void;
};

const noopStore: PickedFilesStore = {
  get: () => undefined,
  has: () => false,
  set: () => undefined,
  delete: () => undefined,
};

export function pickedFilesStore(): PickedFilesStore {
  if (typeof window === "undefined") return noopStore;
  const w = window as unknown as {
    __shipsitePickedFiles?: WeakMap<HTMLInputElement, readonly File[]>;
  };
  if (!w.__shipsitePickedFiles) {
    const map = new WeakMap<HTMLInputElement, readonly File[]>();
    w.__shipsitePickedFiles = map;
    const snapshotPicked = (event: Event) => {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "file" && target.files?.length)
        map.set(target, Array.from(target.files));
    };
    // Window capture: the first registered capture listener on "change"
    // wins the race against the pre-check's stopImmediatePropagation.
    window.addEventListener("change", snapshotPicked, true);
    window.addEventListener("input", snapshotPicked, true);
  }
  const map = w.__shipsitePickedFiles;
  return {
    get: (input) => map.get(input),
    has: (input) => map.has(input),
    set: (input, files) => {
      map.set(input, files);
    },
    delete: (input) => {
      map.delete(input);
    },
  };
}
