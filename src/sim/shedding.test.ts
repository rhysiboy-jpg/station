// Shedding power in fewer tries (#264): the fast loop drops what can't get
// power at once and re-solves only after dropping an item that got some. It
// must reach exactly what the one-item-a-try loop (ADR 0004) does: the same
// loads running, flows, bottlenecks, shed reasons and battery charges.
import { describe, expect, it } from "vitest";
import { BENCH_STATIONS, generateSandbox, loadFixture } from "../../bench/stations";
import { advance } from "./simulation";
import { powerReport, stepPower } from "./power";
import { solvingAfresh } from "./solving.testkit";
import { dayTicks, TICKS_PER_ORBIT } from "./time";
import type { Station } from "./station";

/** Both loops' answers for this station, each worked out on its own copy so nothing remembered is shared. */
function bothWays(station: Station) {
  const answers = () => ({
    report: powerReport(structuredClone(station), true),
    tick: powerReport(structuredClone(station), false),
    step: stepPower(structuredClone(station)),
  });
  return { fast: answers(), slow: solvingAfresh(answers) };
}

/**
 * The station as loaded, a little later (so what ran last tick carries over),
 * and each of those in sunlight and in eclipse, by moving its clock.
 */
function moments(start: Station): Station[] {
  const later = advance(start, 30);
  return [start, later].flatMap((s) => {
    const inOrbit = s.tick % TICKS_PER_ORBIT;
    const at = (t: number) => ({ ...s, tick: s.tick - inOrbit + t });
    return [at(10), at(dayTicks(s) + 10)];
  });
}

/** The same station with its batteries empty: the hardest shortage. */
const drained = (s: Station): Station => ({ ...s, batteries: Object.fromEntries(Object.keys(s.batteries).map((k) => [k, 0])) });

describe("shedding power in fewer tries (#264)", () => {
  it.each(BENCH_STATIONS.map((b) => b.file))("agrees with one item a try on the bench station %s", (file) => {
    for (const s of moments(loadFixture(file))) {
      const { fast, slow } = bothWays(s);
      expect(fast).toEqual(slow);
      const dry = bothWays(drained(s));
      expect(dry.fast).toEqual(dry.slow);
    }
  });

  it("agrees with one item a try on generated stations, day and night, batteries full or empty", () => {
    let shedding = 0;
    for (const size of [8, 16, 30]) {
      for (let seed = 1; seed <= 4; seed++) {
        for (const s of moments(generateSandbox(size, seed))) {
          for (const station of [s, drained(s)]) {
            const { fast, slow } = bothWays(station);
            expect(fast).toEqual(slow);
            if (!fast.report.supplied) shedding++;
          }
        }
      }
    }
    // Many of them are short of power somewhere, so the loops have something to differ on.
    expect(shedding).toBeGreaterThan(30);
  });
});
