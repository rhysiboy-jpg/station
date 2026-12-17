// #227: player text uses the glossary's words. Each word here is on an _Avoid_ line in
// GLOSSARY.md for the thing the game means; the code, comments aside, mustn't say it.
// Ids with a hyphen ("crew-capsule") are code, not player text, and are left alone.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const srcDir = join(import.meta.dirname, "..");

/** Avoid words, each with the glossary term the game uses instead. */
const AVOID: { word: RegExp; use: string }[] = [
  { word: /BEAM/, use: "Expandable module" },
  { word: /[Ii]nflatable/, use: "Expandable module" },
  { word: /[Pp]op-ups?/, use: "Decision, or the thing's own name" },
  { word: /[Gg]uests?/, use: "Visitor" },
  { word: /[Cc]apsules?/, use: "Escape vehicle, or spacecraft" },
  { word: /Research:/, use: "developing an Unlock" },
];

function sources(): string[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return walk(path);
      return entry.name.endsWith(".ts") && !/\.(test|testkit)\.ts$/.test(entry.name) ? [path] : [];
    });
  return [...walk(join(srcDir, "sim")), ...walk(join(srcDir, "ui")), ...walk(join(srcDir, "view")), join(srcDir, "main.ts")];
}

/** The code without its comments, line by line. */
function code(file: string): string[] {
  return readFileSync(file, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ""))
    .split("\n")
    .map((line) => line.replace(/(^|[^:"'`\\])\/\/.*$/, "$1"));
}

describe("player text uses the glossary's words (#227)", () => {
  for (const { word, use } of AVOID) {
    it(`never says ${word.source}: the game says ${use}`, () => {
      const pattern = new RegExp(`(?<![-\\w])${word.source}(?![-\\w])`);
      const found = sources().flatMap((file) => code(file).flatMap((line, i) => (pattern.test(line) ? [`${file.slice(srcDir.length + 1)}:${i + 1}: ${line.trim()}`] : [])));
      expect(found).toEqual([]);
    });
  }
});
