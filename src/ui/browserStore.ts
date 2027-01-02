// What the game keeps: settings, bests and saves. In a browser that's its
// storage; the desktop version keeps files (#404). Either can be blocked, full
// or hold something unreadable: reading then gives nothing, and writing says it
// didn't work, so the game never stops for it.
import { desktop, type Files } from "./desktop";

/** The desktop version's files as they are now: read once, as nothing else changes them while it's open. */
let filed: { files: Files; texts: Map<string, string> } | undefined;

function onFile(): typeof filed {
  const files = desktop()?.files;
  if (!files) return undefined;
  if (filed?.files !== files) {
    filed = { files, texts: new Map(Object.entries(files.all())) };
    bringInStorage(filed);
  }
  return filed;
}

/** The first desktop versions kept everything as a browser does. It's moved once, and forgotten there only when it's safe in files. */
function bringInStorage({ files, texts }: NonNullable<typeof filed>): void {
  try {
    const old = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? "").filter((key) => key.startsWith("orbitwright."));
    if (old.length === 0) return;
    for (const key of old) {
      if (texts.has(key)) continue;
      const text = localStorage.getItem(key)!;
      if (files.write(key, text) !== "kept") return;
      texts.set(key, text);
    }
    if (files.settle()) for (const key of old) localStorage.removeItem(key);
  } catch {
    // Storage blocked: there's nothing to bring.
  }
}

/** What's kept under a key; null if there's nothing, or storage is blocked. */
export function readStored(key: string): string | null {
  const on = onFile();
  if (on) return on.texts.get(key) ?? null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** What became of a value: kept, or not because storage is full, or is blocked. */
export type Stored = "kept" | "full" | "blocked";

/** Keeps a value under a key, and says what became of it. When it isn't kept, what was there before still is. */
export function store(key: string, value: string): Stored {
  const on = onFile();
  if (on) {
    const stored = on.files.write(key, value);
    if (stored === "kept") on.texts.set(key, value);
    return stored;
  }
  try {
    localStorage.setItem(key, value);
    return "kept";
  } catch (error) {
    // Firefox has a name of its own for it.
    const name = (error as { name?: unknown } | null)?.name;
    return name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED" ? "full" : "blocked";
  }
}

/** Keeps a value under a key. Returns false if storage is blocked or full. */
export const writeStored = (key: string, value: string): boolean => store(key, value) === "kept";

/** What this browser wouldn't keep, for the rest of the visit. */
const thisVisit = new Map<string, string>();

/** Remembers something small, never a save: for next time if the browser keeps it, and for this visit whatever it does. */
export function remember(key: string, value: string): void {
  if (writeStored(key, value)) thisVisit.delete(key);
  else thisVisit.set(key, value);
}

/** What was last remembered under a key; null if nothing was. */
export const remembered = (key: string): string | null => thisVisit.get(key) ?? readStored(key);

/** Every key something is kept under; none if storage is blocked. */
export function storedKeys(): string[] {
  const on = onFile();
  if (on) return [...on.texts.keys()];
  try {
    return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((key) => key !== null);
  } catch {
    return [];
  }
}

/** Forgets what's kept under a key. */
export function forgetStored(key: string): void {
  const on = onFile();
  if (on) {
    on.texts.delete(key);
    return on.files.forget(key);
  }
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage blocked: there's nothing kept to forget.
  }
}

function parsed(text: string | null): unknown {
  try {
    return JSON.parse(text ?? "null");
  } catch {
    return null;
  }
}

/** A record remembered as JSON; empty if there's none, or it isn't one. */
export function readRecord(key: string): Record<string, unknown> {
  const value = parsed(remembered(key));
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** A list kept as JSON; empty if there's none, or it isn't one. */
export function readList(key: string): unknown[] {
  const value = parsed(readStored(key));
  return Array.isArray(value) ? value : [];
}
