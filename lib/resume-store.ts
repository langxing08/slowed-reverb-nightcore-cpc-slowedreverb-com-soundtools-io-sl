// The export sign-in gate's resume store (owner decision, 2026-12): when a
// signed-out visitor is sent to Google at the export step, the file they
// picked and the settings on screen are snapshotted here, so the round-trip
// lands back on the same page with the job still loaded and the export
// continues on its own. Only the visitor's own browser sees this: no
// network, no server, no identifier — the record is deleted as soon as it
// is restored, and any new file choice invalidates it.

export type ResumeSnapshot = {
  variantId: string;
  file: File;
  name: string;
  settings: {
    speed: number;
    reverb: number;
    bass: number;
    fadeIn: number;
    fadeOut: number;
    trimA: number;
    trimB: number;
    pitchOn: boolean;
    dropAt: string;
    format: string;
  };
};

const DB_NAME = "slowed-reverb";
const STORE = "resume";

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") {
        resolve(null);
        return;
      }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function resumeGet(key: string): Promise<ResumeSnapshot | null> {
  const db = await openDb();
  if (!db) return null;
  try {
    return await new Promise<ResumeSnapshot | null>((resolve) => {
      try {
        const tx = db.transaction(STORE, "readonly");
        const req = tx.objectStore(STORE).get(key);
        req.onsuccess = () => resolve((req.result as ResumeSnapshot | undefined) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  } finally {
    db.close();
  }
}

/** Resolves true when the record is durably in IndexedDB, false when the
 * browser refused storage (private mode, quota) — the gate says so. */
export async function resumePut(key: string, snapshot: ResumeSnapshot): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  try {
    return await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(snapshot, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  } finally {
    db.close();
  }
}

export async function resumeDel(key: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  } finally {
    db.close();
  }
}
