// #226: player text is escaped wherever the UI builds HTML. esc() is the one escape, and
// every attribute that carries words goes through it, so a title from a save can't close
// the attribute it sits in.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { esc } from "./html";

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

describe("esc", () => {
  it("turns markup characters into text", () => {
    expect(esc(`<b>"Tom" & 'Jo'</b>`)).toBe("&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jo&#39;&lt;/b&gt;");
  });

  it("reads nothing as empty and numbers as text", () => {
    expect(esc(undefined)).toBe("");
    expect(esc(null)).toBe("");
    expect(esc(12)).toBe("12");
  });
});

describe("HTML the UI builds", () => {
  it("has no escape helper but esc()", () => {
    const others = uiSources()
      .filter((file) => !file.endsWith(join("ui", "html.ts")))
      .filter((file) => /&quot;|&amp;/.test(readFileSync(file, "utf8")));
    expect(others).toEqual([]);
  });

  it("escapes every interpolation in an attribute that carries words", () => {
    // From the attribute's opening quote, any ${ before the closing quote must be ${esc(.
    const unescaped = /\b(title|aria-label|data-why|alt|placeholder)="(?:[^"$]|\$(?!\{))*\$\{(?!esc\()/;
    const found = uiSources().flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, i) => (unescaped.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : [])),
    );
    expect(found).toEqual([]);
  });
});
