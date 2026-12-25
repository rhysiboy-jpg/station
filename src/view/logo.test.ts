import { describe, expect, it } from "vitest";
import { iconSvg, logoSvg } from "./logo";

describe("the logo (#356)", () => {
  it("is fixed shapes, with no live text or typeface to wait for", () => {
    for (const svg of [logoSvg(), iconSvg()]) expect(svg).not.toMatch(/<text|font|<image|href/);
    // An outline for each letter but the O, and the holes in its R, B and R.
    expect(logoSvg().match(/M[\d.]/g)?.length).toBe(14);
  });

  it("says the game's name to anyone who can't see it", () => {
    expect(logoSvg()).toContain('aria-label="Orbitwright"');
  });

  it("docks the O to the R, and leaves the icon's node the same on every side", () => {
    const hatches = (svg: string) => [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="4"/g)].map((m) => m.slice(1).map(Number));
    const [, , , right] = hatches(logoSvg());
    // The R's stem starts at 126.
    expect(right![0]! + right![2]!).toBeGreaterThan(126);
    const [top, bottom, left, end] = hatches(iconSvg()) as [number[], number[], number[], number[]];
    expect(top[1]).toBe(0);
    expect(left[0]).toBe(0);
    expect(bottom[1]! + bottom[3]!).toBe(122);
    expect(end[0]! + end[2]!).toBe(122);
  });
});
