// The sounds themselves, as far as numbers can tell (#374): how good they are is for ears.
import { describe, expect, it } from "vitest";
import { LOOPS, make as makeOne, ONCE, RATE, type SoundName, type Wave } from "./make";

const made = new Map<SoundName, Wave>();
const make = (name: SoundName): Wave => {
  if (!made.has(name)) made.set(name, makeOne(name));
  return made.get(name)!;
};

const peak = (x: Float32Array) => x.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
/** How often the wave crosses the middle in a second: higher for a brighter sound. */
const brightness = (x: Float32Array) => (x.reduce((n, v, i) => n + (i > 0 && v >= 0 !== x[i - 1]! >= 0 ? 1 : 0), 0) / x.length) * RATE;

describe("sounds heard once", () => {
  it.each(ONCE)("%s can be heard, doesn't distort, and ends in quiet", (name) => {
    for (const side of make(name)) {
      expect(peak(side)).toBeGreaterThan(0.05);
      expect(peak(side)).toBeLessThan(0.5);
      expect(side.every(Number.isFinite)).toBe(true);
      expect(Math.abs(side.at(-1)!)).toBeLessThan(0.001);
    }
  });

  it("grow louder with how serious they are, and a button is the quietest", () => {
    const loud = (["click", "notice", "warning", "danger"] as const).map((name) => peak(make(name)[0]));
    expect(loud).toEqual([...loud].sort((a, b) => a - b));
  });

  it("are short for a button", () => {
    expect(make("click")[0].length / RATE).toBeLessThan(0.1);
  });
});

describe("sounds that go on", () => {
  it.each(LOOPS)("%s meets its own start without a jump, and stays quieter than any chime", (name) => {
    for (const side of make(name)) {
      expect(peak(side)).toBeGreaterThan(0.005);
      expect(peak(side)).toBeLessThan(0.18);
      const steps = side.reduce((most, v, i) => (i > 0 ? Math.max(most, Math.abs(v - side[i - 1]!)) : most), 0);
      expect(Math.abs(side[0]! - side.at(-1)!)).toBeLessThanOrEqual(steps);
    }
  });

  it("differ from each other: a hiss is brighter than a whir, and a whir than a pump", () => {
    const [pump, whir, hiss] = (["pump", "whir", "hiss"] as const).map((name) => brightness(make(name)[0]));
    expect(hiss).toBeGreaterThan(whir!);
    expect(whir).toBeGreaterThan(pump!);
  });
});
