// The tick and the readings share their solves (#265): power works out what
// runs once, whether or not bottlenecks are asked for, and heat keeps its
// fair-share search by what it was given. Sharing must change nothing: the
// readings come out the same whether the tick ran first or not, and so does
// the tick.
import { describe, expect, it } from "vitest";
import { BENCH_STATIONS, generateSandbox, loadFixture } from "../../bench/stations";
import { heatFlows } from "./heat";
import { stationReadings } from "./readings";
import { advance } from "./simulation";
import type { Station } from "./station";
import { dayTicks, TICKS_PER_ORBIT } from "./time";

/** The station in sunlight and in eclipse, each with its batteries as they are and empty: shortages shed, for different reasons. */
function moments(s: Station): Station[] {
  const inOrbit = s.tick % TICKS_PER_ORBIT;
  const at = (t: number): Station => ({ ...s, tick: s.tick - inOrbit + t });
  const drained = (x: Station): Station => ({ ...x, batteries: Object.fromEntries(Object.keys(x.batteries).map((k) => [k, 0])) });
  return [at(10), at(dayTicks(s) + 10)].flatMap((x) => [x, drained(x)]);
}

const readingsOf = (s: Station) => {
  const r = stationReadings(s);
  return { power: r.power, heat: r.heat, failure: r.failure };
};

/** A module's heat with some extra made in it, as the needs readout asks (needs.ts). */
const withExtra = (s: Station) => {
  const id = (s.modules[0] as { id: number }).id;
  return heatFlows(s, stationReadings(s).power, false, { [id]: 5 }).modules[id];
};

/**
 * Each answer worked out on a fresh copy alone, and again with the others
 * worked out on the same copy, before and after it. Readings are compared
 * after the tick has run too, so a later solve can't have changed them.
 */
function bothOrders(station: Station) {
  const alone = {
    readings: readingsOf(structuredClone(station)),
    extra: withExtra(structuredClone(station)),
    tick: advance(structuredClone(station), 1),
  };
  const tickFirst = structuredClone(station);
  advance(tickFirst, 1);
  const readingsFirst = structuredClone(station);
  const before = readingsOf(readingsFirst);
  const tick = advance(readingsFirst, 1);
  return { alone, shared: { readings: before, extra: withExtra(readingsFirst), tick }, afterTick: { readings: readingsOf(tickFirst), extra: withExtra(tickFirst) } };
}

/** Every way round gives the answers worked out alone. */
function expectSame(station: Station) {
  const { alone, shared, afterTick } = bothOrders(station);
  expect(shared).toEqual(alone);
  expect(afterTick).toEqual({ readings: alone.readings, extra: alone.extra });
}

describe("the tick and the readings share their solves (#265)", () => {
  it.each(BENCH_STATIONS.map((b) => b.file))("change nothing on the bench station %s", (file) => {
    for (const s of [loadFixture(file), advance(loadFixture(file), 40)].flatMap(moments)) {
      expectSame(s);
    }
  });

  it("change nothing on generated stations", () => {
    for (const size of [8, 30]) {
      for (let seed = 1; seed <= 3; seed++) {
        for (const s of moments(advance(generateSandbox(size, seed), 20))) {
          expectSame(s);
        }
      }
    }
  });
});
