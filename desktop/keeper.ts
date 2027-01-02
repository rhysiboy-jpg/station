// What the game keeps, as files (#404), each under the key the page knows it by. A new version is written beside the old
// one, made safe on the disk, and only then put in its place: whenever the power goes, one whole version is there.
// The page is answered as soon as it's written. Making it safe can take long enough to see, so it's done in between.
import { closeSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { open } from "node:fs/promises";
import { join } from "node:path";
import type { Files } from "../src/ui/desktop";

/** Keys are the game's own, and become file names: letters, numbers and hyphens, with dots between. */
const KEY = /^orbitwright\.((?:[A-Za-z0-9-]+\.)*[A-Za-z0-9-]+)$/;
/** What the player has done goes with the saved games, which Steam can copy to their other computers; the rest suits this one. */
const DONE = /^(game|games|campaign|autosave|bests|campaignBests|achievements|tour|briefings|guide)(\.|$)/;
const SAVES = { folder: "saves", ending: ".json" };
const SETTINGS = { folder: "settings", ending: ".txt" };
const PLACES = [SAVES, SETTINGS];
const NEW = ".new";

/** Where a key's file is, inside the folder for them all; null if it isn't a key of the game's. */
export function placeOf(key: string): string | null {
  const name = key.length <= 150 ? KEY.exec(key)?.[1] : undefined;
  if (!name) return null;
  const { folder, ending } = DONE.test(name) ? SAVES : SETTINGS;
  return join(folder, `${name}${ending}`);
}

const why = (error: unknown): "full" | "blocked" => (["ENOSPC", "EDQUOT"].includes((error as NodeJS.ErrnoException).code ?? "") ? "full" : "blocked");
/** Removes a file if it can. */
function clear(file: string): void {
  try {
    rmSync(file, { force: true });
  } catch {
    // It's only in the way, and is cleared at the next start.
  }
}
const pause = (ms: number): void => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Keeps files in this folder, which it makes. `note` is told what goes wrong. */
export function keeper(folder: string, note: (text: string) => void = () => {}): Files {
  for (const place of PLACES) {
    try {
      const at = join(folder, place.folder);
      mkdirSync(at, { recursive: true });
      // Left by a program that stopped in the middle: the version before is whole, so it's the one that counts.
      for (const name of readdirSync(at)) if (name.endsWith(NEW)) rmSync(join(at, name), { force: true });
    } catch {
      // Nowhere to keep anything: each write says so.
    }
  }

  /** Written, but not yet in place: the new version's file, by where it goes. */
  const waiting = new Map<string, string>();
  /** Those that couldn't be put in place for some seconds: the player has to be told. */
  const stuck = new Set<string>();
  let count = 0;
  let working = false;

  /** Puts a new version in place. Something else, such as a virus scanner, can hold a file for a moment: then not yet. */
  function swap(to: string, from: string): boolean {
    try {
      renameSync(from, to);
      waiting.delete(to);
      stuck.delete(to);
      return true;
    } catch {
      return false;
    }
  }

  async function makeSafe(): Promise<void> {
    if (working) return;
    working = true;
    for (let tries = 0; waiting.size > 0 && tries < 50; ) {
      const [to, from] = [...waiting][tries % waiting.size]!;
      try {
        const file = await open(from, "r+");
        await file.sync().finally(() => file.close());
      } catch {
        // Replaced meanwhile by a newer version, or put in place by `settle`.
      }
      if (waiting.get(to) !== from || swap(to, from)) continue;
      tries++;
      await new Promise((done) => setTimeout(done, 100));
    }
    for (const to of waiting.keys()) {
      stuck.add(to);
      note(`Couldn't put a file in place: ${to}`);
    }
    working = false;
  }

  /** Forgets a version that was waiting to go in place. */
  function drop(to: string): void {
    const from = waiting.get(to);
    waiting.delete(to);
    if (from) clear(from);
  }

  return {
    all() {
      const found: Record<string, string> = {};
      for (const { folder: inside, ending } of PLACES) {
        try {
          for (const name of readdirSync(join(folder, inside))) {
            const key = `orbitwright.${name.slice(0, -ending.length)}`;
            if (placeOf(key) !== join(inside, name)) continue;
            try {
              found[key] = readFileSync(join(folder, inside, name), "utf8");
            } catch {
              // Held by something else, or damaged: left alone, as it may be read next time.
            }
          }
        } catch {
          // No folder: nothing's kept.
        }
      }
      return found;
    },
    write(key, text) {
      const place = placeOf(key);
      if (!place) return "blocked";
      const to = join(folder, place);
      const from = `${to}.${++count}${NEW}`;
      try {
        writeFileSync(from, text);
      } catch (error) {
        clear(from);
        note(`Couldn't write a file: ${(error as Error).message}`.replace(/\.\d+\.new/, ""));
        return why(error);
      }
      drop(to);
      waiting.set(to, from);
      void makeSafe();
      return stuck.has(to) ? "blocked" : "kept";
    },
    forget(key) {
      const place = placeOf(key);
      if (!place) return;
      const at = join(folder, place);
      drop(at);
      clear(at);
    },
    settle() {
      for (const [to, from] of [...waiting]) {
        try {
          const file = openSync(from, "r+");
          fsyncSync(file);
          closeSync(file);
        } catch {
          // Put in place all the same: it's the newest there is.
        }
        for (let tries = 0; !swap(to, from) && tries < 20; tries++) pause(50);
      }
      return waiting.size === 0;
    },
  };
}
