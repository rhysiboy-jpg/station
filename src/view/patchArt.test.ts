// Mission patches drawn from their data (#296).
import { describe, expect, it } from "vitest";
import { PATCH_COLOURS, PATCH_SHAPES, PATCH_SYMBOLS, type MissionPatch, type PatchShape, type PatchSymbol } from "../sim";
import { colourDistance, LOOK_DISTANCE, patchColours, reservedColours } from "./palette";
import { BORDER, patchInWords, patchParts, patchSvg, SHAPES, SYMBOLS, type Point } from "./patchArt";

const shapes = Object.keys(PATCH_SHAPES) as PatchShape[];
const symbols = Object.keys(PATCH_SYMBOLS) as PatchSymbol[];
const base: MissionPatch = { name: "Long Meadow", shape: "round", symbol: "star", ground: "navy", symbolColour: "white", trim: "rust" };

/** How far a point is from the nearest edge of an outline. */
const fromEdge = ([px, py]: Point, outline: Point[]): number =>
  Math.min(
    ...outline.map(([ax, ay], i) => {
      const [bx, by] = outline[(i + 1) % outline.length] as Point;
      const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
      return Math.hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay));
    }),
  );
const inside = ([px, py]: Point, outline: Point[]): boolean =>
  outline.reduce((within, [ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length] as Point;
    return ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax ? !within : within;
  }, false);

describe("a Mission patch (#296)", () => {
  it("each symbol stays within its circle, and each shape holds that circle clear of its border", () => {
    for (const id of symbols) {
      for (const { points, line } of SYMBOLS[id]) for (const [x, y] of points) expect(Math.hypot(x, y) + (line ?? 0) / 2, `${id} at ${x},${y}`).toBeLessThanOrEqual(1.05);
    }
    for (const id of shapes) {
      const { outline, symbol } = SHAPES[id];
      expect(inside([symbol.x, symbol.y], outline), id).toBe(true);
      expect(fromEdge([symbol.x, symbol.y], outline), id).toBeGreaterThanOrEqual(symbol.r * 1.05 + BORDER / 2);
      for (const p of outline) for (const v of p) {
        expect(v, id).toBeGreaterThanOrEqual(BORDER / 2);
        expect(v, id).toBeLessThanOrEqual(100 - BORDER / 2);
      }
    }
  });

  it("every shape with every symbol is its own drawing, in only the patch's colours", () => {
    const seen = new Set<string>();
    for (const shape of shapes) {
      for (const symbol of symbols) {
        const patch = { ...base, shape, symbol };
        const used = new Set(patchParts(patch).map((p) => ("fill" in p ? p.fill : p.stroke)));
        expect([...used].sort(), `${shape} ${symbol}`).toEqual([patchColours.navy, patchColours.white, patchColours.rust].sort());
        seen.add(patchSvg(patch).replace(/aria-label="[^"]*"/, ""));
      }
    }
    expect(seen.size).toBe(shapes.length * symbols.length);
  });

  it("with two colours, draws the trim in the symbol's", () => {
    const { trim: _trim, ...two } = base;
    expect(patchParts(two)).toEqual(patchParts({ ...base, trim: "white" }));
  });

  it("offers only colours clear of the reserved ones, and told apart from each other", () => {
    expect(Object.keys(patchColours).sort()).toEqual(Object.keys(PATCH_COLOURS).sort());
    const all = Object.entries(patchColours);
    for (const [i, [name, colour]] of all.entries()) {
      for (const r of reservedColours) expect(colourDistance(colour, r), `${name} near ${r.toString(16)}`).toBeGreaterThanOrEqual(LOOK_DISTANCE);
      for (const [other, c] of all.slice(i + 1)) expect(colourDistance(colour, c), `${name} and ${other}`).toBeGreaterThanOrEqual(45);
    }
  });

  it("says what it is in words, with the name escaped", () => {
    expect(patchInWords(base)).toBe("Mission patch of Long Meadow: round, star, in navy, white and rust");
    expect(patchSvg({ ...base, name: 'A "b" & c' })).toContain("of A &quot;b&quot; &amp; c:");
  });
});
