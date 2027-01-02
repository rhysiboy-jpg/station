// What the desktop version is allowed to open and where its files are: the rules, with no Electron in them, so they can
// be tested anywhere.
import { join, normalize, sep } from "node:path";

/** Where the game lives inside the program. Never change it: what the first desktop versions kept in Chromium's storage belongs to this address, and is moved to files from there (#404). */
export const ORIGIN = "app://game";
export const START = `${ORIGIN}/index.html`;

/** The game's own pages are all the window may ever show. */
export function isGame(url: string): boolean {
  return url === ORIGIN || url.startsWith(`${ORIGIN}/`);
}

/** Links out go to the player's own browser, and only to ordinary secure pages. */
export function opensOutside(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

/** The file an address asks for, inside the game's folder; null if it's anywhere else. */
export function fileFor(url: string, folder: string): string | null {
  if (!isGame(url)) return null;
  let path: string;
  try {
    path = decodeURIComponent(new URL(url).pathname);
  } catch {
    return null;
  }
  if (path.includes("\0")) return null;
  const home = normalize(folder + sep);
  const file = normalize(join(home, path === "/" || path === "" ? "index.html" : path));
  return file.startsWith(home) ? file : null;
}

/**
 * What the page may load: only what ships with the game, so nothing is fetched from the internet and nothing is sent.
 * PixiJS makes some of its drawing code as it goes, which needs 'unsafe-eval'; what it makes comes only from the game.
 */
export const POLICY = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-eval'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  "connect-src 'self' data: blob:",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  woff2: "font/woff2",
  ogg: "audio/ogg",
  mp3: "audio/mpeg",
};

/** What kind of file it is, for Chromium: it won't run a script that isn't called one. */
export const typeOf = (file: string): string => TYPES[file.slice(file.lastIndexOf(".") + 1).toLowerCase()] ?? "application/octet-stream";
