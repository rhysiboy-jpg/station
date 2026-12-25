// The 3D code stays out of the game's first download (#342, ADR 0011): only Camera mode's drawing uses Three.js,
// and only an import() that runs when Camera mode opens reaches it. The browser test checks the built files.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const src = join(import.meta.dirname, "..");
const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
const sources = new Map(files.map((f) => [relative(src, join(src, f)), readFileSync(join(src, f), "utf8")]));
const DRAWING = ["view/cameraEarth.ts", "view/cameraFigures.ts", "view/cameraKit.ts", "view/cameraOutside.ts", "view/cameraShapes.ts", "view/cameraSky.ts", "view/cameraView.ts"];

describe("camera mode's 3D code", () => {
  it("is the only code that uses Three.js", () => {
    expect([...sources].filter(([, text]) => /from "three[/"]/.test(text)).map(([f]) => f).sort()).toEqual(DRAWING);
  });
  it("is only loaded when it's needed", () => {
    const loads = [...sources].filter(([f, text]) => !DRAWING.includes(f) && /^import (?!type)[^;]*"[^"]*\/(cameraEarth|cameraFigures|cameraKit|cameraOutside|cameraShapes|cameraSky|cameraView)"/m.test(text));
    expect(loads.map(([f]) => f)).toEqual([]);
  });
});
