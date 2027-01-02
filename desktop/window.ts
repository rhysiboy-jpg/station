// Where the game's window goes (#406): as it was left, if that's still somewhere the player can see. No Electron here,
// so it can be tested anywhere.

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Left extends Box {
  maximized: boolean;
}

/** The smallest the game's menus and panels fit in. */
export const LEAST = { width: 1024, height: 600 };
/** What main.ts keeps the window's place under, beside the page's settings. */
export const WINDOW_KEY = "orbitwright.window";

/** How the window was left, or null if that isn't known. */
export function readLeft(text: string | undefined): Left | null {
  try {
    const { x, y, width, height, maximized } = JSON.parse(text ?? "null") as Left;
    return [x, y, width, height].every(Number.isSafeInteger) ? { x, y, width, height, maximized: maximized === true } : null;
  } catch {
    return null;
  }
}

const shared = (a: Box, b: Box): { width: number; height: number } => ({
  width: Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x),
  height: Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y),
});

/**
 * Where a window that was here can go now, given the free part of each screen: kept whole on the screen that has most of
 * it. Null if none has enough of it to take hold of, as when its screen is gone.
 */
export function fitted(window: Box, screens: readonly Box[]): Box | null {
  let [best, most]: [Box | null, number] = [null, 0];
  for (const screen of screens) {
    const { width, height } = shared(window, screen);
    if (width >= 100 && height >= 100 && width * height > most) [best, most] = [screen, width * height];
  }
  if (!best) return null;
  const width = Math.min(Math.max(window.width, LEAST.width), best.width);
  const height = Math.min(Math.max(window.height, LEAST.height), best.height);
  const within = (at: number, size: number, from: number, room: number): number => Math.max(from, Math.min(at, from + room - size));
  return { x: within(window.x, width, best.x, best.width), y: within(window.y, height, best.y, best.height), width, height };
}
