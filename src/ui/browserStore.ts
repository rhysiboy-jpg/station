// This browser's storage, for settings, bests and saves. Storage can be
// blocked, full or hold something unreadable: reading then gives nothing, and
// writing says it didn't work, so the game never stops for it.

/** What's kept under a key; null if there's nothing, or storage is blocked. */
export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Keeps a value under a key. Returns false if storage is blocked or full: it lasts for this visit only. */
export function writeStored(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** Forgets what's kept under a key. */
export function forgetStored(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage blocked: there's nothing kept to forget.
  }
}

function parsed(key: string): unknown {
  try {
    return JSON.parse(readStored(key) ?? "null");
  } catch {
    return null;
  }
}

/** A record kept as JSON; empty if there's none, or it isn't one. */
export function readRecord(key: string): Record<string, unknown> {
  const value = parsed(key);
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** A list kept as JSON; empty if there's none, or it isn't one. */
export function readList(key: string): unknown[] {
  const value = parsed(key);
  return Array.isArray(value) ? value : [];
}

/** A setting that's on unless it was turned off. */
export const readOn = (key: string): boolean => readStored(key) !== "off";
export const writeOn = (key: string, on: boolean): boolean => writeStored(key, on ? "on" : "off");
