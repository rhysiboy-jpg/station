// Small rounded shapes with few corners (#341).
import { Graphics } from "pixi.js";
import { describe, expect, it } from "vitest";
import { disc, rounded } from "./shapes";

const box = (g: Graphics) => {
  const { minX, minY, maxX, maxY } = g.fill(0xffffff).getLocalBounds();
  return [minX, minY, maxX, maxY];
};

describe("small rounded shapes (#341)", () => {
  it.each([0.5, 2, 3.5, 8, 50])("reach exactly as far as Pixi's own, with corners of %s", (r) => {
    const near = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 5));
    near(box(rounded(new Graphics(), 3, 4, 20, 12, r)), [3, 4, 23, 16]);
    near(box(disc(new Graphics(), 10, 10, r)), [10 - r, 10 - r, 10 + r, 10 + r]);
  });
});
