// Earth's weather behind the station (#285): the prevailing winds and the
// ordinary storms, from the seed and the clock alone.
import { describe, expect, it } from "vitest";
import { BASINS, MAX_STORMS, stormsAt, windAt, type Storm } from "./weather";

/** The storms every few orbits over a long game. */
function overTime(seed: number, orbits = 2000, step = 2.5): Storm[][] {
  const out: Storm[][] = [];
  for (let t = 0; t < orbits; t += step) out.push(stormsAt(seed, t));
  return out;
}

describe("the weather behind the station (#285)", () => {
  it("the trade winds blow west in the tropics and the westerlies east at mid-latitudes, faster", () => {
    expect(windAt(0)).toBeLessThan(0);
    expect(windAt(10)).toBeLessThan(0);
    expect(windAt(-10)).toBeLessThan(0);
    expect(windAt(45)).toBeGreaterThan(0);
    expect(windAt(-50)).toBeGreaterThan(0);
    expect(windAt(48)).toBeGreaterThan(-windAt(0));
  });

  it("is the same for the same seed and moment, and different for another seed", () => {
    expect(stormsAt(7, 123.4)).toEqual(stormsAt(7, 123.4));
    const one = JSON.stringify(overTime(1, 400));
    expect(JSON.stringify(overTime(2, 400))).not.toEqual(one);
  });

  it("storms keep to the seas where such storms really form and travel", () => {
    // Tropical cyclones stay in their hemisphere's tropics and subtropics.
    const bands: Record<string, [number, number]> = {
      atlantic: [8, 40],
      "east-pacific": [8, 30],
      "west-pacific": [6, 40],
      "south-indian": [-35, -8],
    };
    for (const seed of [1, 2, 3]) {
      for (const storms of overTime(seed)) {
        for (const s of storms) {
          const [lo, hi] = bands[s.basin]!;
          expect(s.latitude, `${s.basin} ${s.latitude}`).toBeGreaterThanOrEqual(lo);
          expect(s.latitude, `${s.basin} ${s.latitude}`).toBeLessThanOrEqual(hi);
          expect(Math.abs(s.longitude)).toBeLessThanOrEqual(180);
        }
      }
    }
  });

  it("storms come and go: they build from nothing, and there are never more than the basins allow", () => {
    const all = overTime(5);
    const counts = all.map((s) => s.length);
    expect(Math.max(...counts)).toBeLessThanOrEqual(MAX_STORMS);
    // Now and then one or two, sometimes none at all.
    const average = counts.reduce((a, b) => a + b, 0) / counts.length;
    expect(average).toBeGreaterThan(0.8);
    expect(average).toBeLessThan(MAX_STORMS * 0.7);
    expect(counts.some((n) => n === 0)).toBe(true);
    for (const basin of Object.keys(BASINS)) {
      const present = all.filter((storms) => storms.some((s) => s.basin === basin)).length;
      expect(present, basin).toBeGreaterThan(0);
      expect(present, basin).toBeLessThan(all.length);
    }
    for (const s of all.flat()) {
      expect(s.strength).toBeGreaterThanOrEqual(0);
      expect(s.strength).toBeLessThanOrEqual(1);
    }
  });

  it("a storm drifts west and away from the equator, as tropical storms do", () => {
    // Follow each storm for a few orbits while it's about.
    const moves: Record<string, number[]> = {};
    for (let t = 0; t < 1500; t += 5) {
      const now = stormsAt(4, t);
      const soon = stormsAt(4, t + 2);
      for (const s of now) {
        const later = soon.find((x) => x.basin === s.basin && Math.abs(x.latitude - s.latitude) < 1 && Math.abs(x.radius - s.radius) < 1e-9);
        if (!later) continue;
        let east = later.longitude - s.longitude;
        if (east > 180) east -= 360;
        if (east < -180) east += 360;
        (moves[s.basin] ??= []).push(east);
        expect(Math.abs(later.latitude)).toBeGreaterThanOrEqual(Math.abs(s.latitude));
      }
    }
    const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
    for (const basin of Object.keys(BASINS)) expect(median(moves[basin]!), basin).toBeLessThan(0);
  });
});
