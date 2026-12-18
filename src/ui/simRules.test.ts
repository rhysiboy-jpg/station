// #229: the sim owns the game's numbers and rules (ADR 0001); the UI asks it rather than working them out again.
// Each pattern below is a rule the UI once restated, with the sim function that answers it now.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const srcDir = join(import.meta.dirname, "..");

function uiSources(): string[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return walk(path);
      return entry.name.endsWith(".ts") && !/\.(test|testkit)\.ts$/.test(entry.name) ? [path] : [];
    });
  return [...walk(join(srcDir, "ui")), ...walk(join(srcDir, "view")), join(srcDir, "main.ts")];
}

const RESTATED: [RegExp, string][] = [
  [/\.split\(":"\)/, "a mount key taken apart: use parseMountKey"],
  [/startsWith\(`\$\{[^}]*\}:`\)/, "a mount key read by its prefix: use moduleDamaged or parseMountKey"],
  [/LAUNCH_TRANSIT_ORBITS/, "transit worked out again: use arrivalTick"],
  [/\blaunchCredit\b/, "launch credit worked out again: use launchQuote"],
  [/HOSTING\.wishBonus/, "the wish bonus worked out again: use wishBonus"],
  [/[×*] ?(20|50)\b|1,000 −/, "the score's numbers written out: use SCORE"],
  [/\bGUIDE_DONE\b|\bGUIDE_WAITS\b/, "the guide's progress worked out in the UI: use guideProgress"],
];

describe("the UI doesn't restate sim rules (#229)", () => {
  it.each(RESTATED)("%s", (pattern, why) => {
    const found = uiSources().flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .map((line, i) => ({ line: line.replace(/\/\/.*$|^\s*(\/\*\*?|\*).*$/, ""), at: `${file.slice(srcDir.length + 1)}:${i + 1}` }))
        .filter(({ line }) => pattern.test(line))
        .map(({ at }) => `${at}: ${why}`),
    );
    expect(found).toEqual([]);
  });
});
