// What each part does, in the build menu's few words (#340).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EQUIPMENT_TYPES, MODULE_TYPES } from "./index";

const parts = [...Object.values(MODULE_TYPES), ...Object.values(EQUIPMENT_TYPES)];

const lines = readFileSync(join(import.meta.dirname, "../../GLOSSARY.md"), "utf8").split("\n");
const terms = lines.flatMap((line) => /^\*\*(.+)\*\*:/.exec(line)?.[1]?.toLowerCase() ?? []);

/** Every word the glossary says to avoid, without its notes in brackets. */
const avoid = lines
  .filter((line) => line.startsWith("_Avoid_:"))
  .flatMap((line) => line.slice("_Avoid_:".length).replace(/\([^)]*\)/g, "").split(","))
  .map((word) => word.trim().toLowerCase())
  // The glossary's own words, avoided only where they'd mean something else.
  .filter((word) => word.length > 2 && !terms.includes(word.replace(/s$/, "")) && !parts.some((p) => p.name.toLowerCase().includes(word)));

describe("what each part does, in a few words (#340)", () => {
  it.each(parts.map((p) => [p.name, p.does]))("%s: a short sentence in the glossary's words", (_, does) => {
    expect(does).toMatch(/^[A-Z].*\.$/);
    expect(does.length).toBeGreaterThan(10);
    // Two lines in the build menu.
    expect(does.length).toBeLessThanOrEqual(50);
    expect(avoid.filter((word) => new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(does))).toEqual([]);
  });
});
