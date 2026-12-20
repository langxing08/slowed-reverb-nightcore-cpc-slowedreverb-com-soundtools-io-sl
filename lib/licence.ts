// The Pro licence (pricing contract mon-impl-2 / mon-impl-3): the Waffo
// checkout grants a licence key, the buyer unlocks a device with it, and the
// key lives in this browser's localStorage — there is no account system.
// The key's presence unlocks the pitch-preserving slow, the Half-time Drop
// and the 50-file batch inside the tool. The free tier never needs it.
//
// The Worker grants keys matching LICENCE_PATTERN (backend/pay.mjs). The
// tool trusts the key's presence locally, exactly as the contract's
// "licence key verified locally" line describes it.

export const LICENCE_EVENT = "sr-licence-changed";

const LICENCE_STORAGE_KEY = "sr_licence";

/** The shape the Worker grants: SRV-XXXXX-XXXXX-XXXXX-XXXXX. */
export const LICENCE_PATTERN = /^SRV-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}$/;

export function readLicence(): string {
  try {
    return window.localStorage.getItem(LICENCE_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function licenceLooksValid(key: string): boolean {
  return LICENCE_PATTERN.test(key.trim().toUpperCase());
}

/** A device is unlocked when a well-formed key is stored. */
export function hasLicence(): boolean {
  return licenceLooksValid(readLicence());
}

export function saveLicence(key: string): void {
  try {
    window.localStorage.setItem(LICENCE_STORAGE_KEY, key.trim().toUpperCase());
  } catch {
    // Storage blocked (private mode): the unlock page keeps showing the
    // key so the visitor can paste it per session; nothing else breaks.
  }
  window.dispatchEvent(new Event(LICENCE_EVENT));
}

export function clearLicence(): void {
  try {
    window.localStorage.removeItem(LICENCE_STORAGE_KEY);
  } catch {
    // ignore — same failure the read path tolerates
  }
  window.dispatchEvent(new Event(LICENCE_EVENT));
}
