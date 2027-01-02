// What went wrong, in a file a player can send (#408). Nothing sends it by itself, it can't grow without limit, and
// there's nothing personal in it: not who they are, which is in the name of every folder of theirs, nor their games.
import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import { join } from "node:path";

/** A file this long is put aside, in place of the one before it: so there are never more than two. */
export const MOST_BYTES = 256 * 1024;
const MOST_LETTERS = 4000;
/** How much one run may say: the same trouble every frame would say it all in a minute. */
const MOST_NOTES = 200;

export interface Log {
  readonly folder: string;
  note(text: string): void;
}

/** Takes the player's name out: what follows the folder for users, however the path is written. */
export const unnamed = (text: string): string => text.replace(/((?:\/|\\+|%5C)(?:Users|home)(?:\/|\\+|%5C))[^\\/:*?"<>|\r\n%]+(?:%20[^\\/:*?"<>|\r\n%]+)*/gi, "$1player");

/** Keeps a log in this folder, which it makes. `home`: the player's own folder, wherever it is. */
export function logIn(folder: string, home: string, now: () => Date = () => new Date()): Log {
  const file = join(folder, "log.txt");
  const said = new Set<string>();
  return {
    folder,
    note(text) {
      const words = unnamed(text.split(home).join("~")).slice(0, MOST_LETTERS);
      if (said.has(words) || said.size >= MOST_NOTES) return;
      said.add(words);
      try {
        mkdirSync(folder, { recursive: true });
        if ((statSync(file, { throwIfNoEntry: false })?.size ?? 0) > MOST_BYTES) renameSync(file, join(folder, "log-before.txt"));
        appendFileSync(file, `${now().toISOString().slice(0, 19).replace("T", " ")}  ${words.replace(/\r?\n/g, "\r\n    ")}\r\n`);
      } catch {
        // There's nowhere to say so.
      }
    },
  };
}

/** What an error says, with where it happened. */
export const wordsOf = (error: unknown): string => (error instanceof Error ? error.stack || `${error.name}: ${error.message}` : String(error));
