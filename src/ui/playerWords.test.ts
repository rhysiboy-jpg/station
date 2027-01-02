// #227: player text uses the glossary's words. Each word here is on an _Avoid_ line in
// GLOSSARY.md for the thing the game means; the code, comments aside, mustn't say it.
// Ids with a hyphen ("crew-carrier") are code, not player text, and are left alone.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { HOSTS } from "./hostWords";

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

describe("the desktop version doesn't talk like a browser (#407)", () => {
  const BROWSER_WORDS = /\b(browsers?|tabs?|(web ?)?page|websites?|reload(ed|ing)?|download(ed|ing)?)\b/i;
  it("in the words of its own", () => {
    for (const words of Object.values(HOSTS.desktop)) for (const said of typeof words === "string" ? [words] : [words(true), words(false)]) expect(said).not.toMatch(BROWSER_WORDS);
  });
  it("and what both say is said without them", () => {
    // Sentences, not the code's own names: a capital or a lower-case word after a quote or a tag, then a space.
    const sentences = (text: string) => [...text.matchAll(/["'`>]([A-Za-z][^"`<>]* [^"`<>]*)/g)].map((m) => m[1]!);
    const html = readFileSync(join(srcDir, "..", "index.html"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
    const files: [string, string][] = [["index.html", html], ...sources().filter((file) => !file.endsWith("hostWords.ts")).map((file): [string, string] => [file.slice(srcDir.length + 1), code(file).join("\n")])];
    const found = files.flatMap(([name, text]) => text.split("\n").flatMap((line) => sentences(line).filter((said) => BROWSER_WORDS.test(said)).map((said) => `${name}: ${said}`)));
    expect(found).toEqual([]);
  });
});
