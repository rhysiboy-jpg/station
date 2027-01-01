import { describe, expect, it } from "vitest";
import { iconSvg, iconSvgAt, logoSvg } from "./logo";

describe("the logo (#422)", () => {
  it("is fixed shapes, with no live text or typeface to wait for", () => {
    for (const svg of [logoSvg(), iconSvg()]) expect(svg).not.toMatch(/<text|font|<image|href/);
  });

  it("says the game's name to anyone who can't see it", () => {
    expect(logoSvg()).toContain('aria-label="Earthstar"');
  });

  it("leaves as much room before the word as after it, which is how it lines up with the menu", () => {
    const [left, , wide] = /viewBox="([^"]+)"/.exec(logoSvg())![1]!.split(" ").map(Number) as [number, number, number];
    const starts = [...logoSvg().matchAll(/translate\(([\d.]+)\)/g)].map((m) => Number(m[1]));
    expect(starts).toHaveLength(9);
    expect(Math.min(...starts)).toBe(0);
    // The last letter is an R, 73.7 wide.
    expect(left + wide - (Math.max(...starts) + 73.7)).toBeCloseTo(-left, 1);
  });

  it("has every shape it refers to", () => {
    for (const [, id] of logoSvg().matchAll(/url\(#([^)]+)\)/g)) expect(logoSvg()).toContain(`id="${id}"`);
  });

  it("has an icon drawn more plainly when it's small", () => {
    expect(iconSvgAt(16)).toBe(iconSvgAt(32));
    expect(iconSvgAt(256)).toBe(iconSvgAt(48));
    expect(iconSvgAt(16)).not.toBe(iconSvgAt(256));
  });
});
