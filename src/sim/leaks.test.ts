// Air pressure and leaks (#155): a leak drains its open air network, slower in
// a bigger one; closing a hatch confines it; red pressure moves crew out and
// takes the module offline; with no leak, pressure fills back up.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  createStation,
  failureOf,
  hatchesOf,
  leakAlerts,
  loadStation,
  NOMINAL_PRESSURE_KPA,
  PRESSURE_LIMITS,
  pressureOf,
  saveStation,
  TICKS_PER_ORBIT,
  withLeak,
  type Command,
  type CommandResult,
  type Station,
} from "./index";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);

// Core node (1, 20 m³); habitat (2, 120 m³) south; life support (3, 40 m³) south of that: 180 m³, a three-module network.
const built = () =>
  run(
    createStation(),
    { type: "place", module: "habitat", position: { x: 0, y: 1 }, rotation: 0 },
    { type: "place", module: "life-support", position: { x: 0, y: 4 }, rotation: 0 },
  );
const between = (station: Station, x: number, y: number): string => {
  const h = hatchesOf(station).find(({ connection: { a, b } }) => [a.moduleId, b.moduleId].sort().join() === [x, y].sort().join());
  if (!h) throw new Error("no hatch");
  return h.key;
};
/** The first tick at which a module's pressure falls below a level, stepping an orbit's tenth at a time. */
function orbitsUntil(station: Station, id: number, below: number, limit = 4): number {
  let s = station;
  for (let t = 0; t <= limit * 10; t++) {
    if (pressureOf(s, id) < below) return t / 10;
    s = advance(s, TICKS_PER_ORBIT / 10);
  }
  return Infinity;
}

describe("air pressure", () => {
  it("starts at nominal everywhere, and stays there with no leak", () => {
    const s = advance(built(), 600);
    for (const id of [1, 2, 3]) expect(pressureOf(s, id)).toBe(NOMINAL_PRESSURE_KPA);
    expect(s.pressure).toEqual({});
  });

  it("falls across the whole open network a leak is on, evenly", () => {
    const s = advance(withLeak(built(), 3, "small"), 300);
    const p = pressureOf(s, 1);
    expect(p).toBeLessThan(NOMINAL_PRESSURE_KPA);
    expect(pressureOf(s, 2)).toBeCloseTo(p, 9);
    expect(pressureOf(s, 3)).toBeCloseTo(p, 9);
  });

  it("from a small leak, reaches yellow in about half an orbit and red in about 1½ orbits on a three-module network", () => {
    const s = withLeak(built(), 3, "small");
    expect(orbitsUntil(s, 2, PRESSURE_LIMITS.yellow)).toBeGreaterThanOrEqual(0.4);
    expect(orbitsUntil(s, 2, PRESSURE_LIMITS.yellow)).toBeLessThanOrEqual(0.6);
    expect(orbitsUntil(s, 2, PRESSURE_LIMITS.red)).toBeGreaterThanOrEqual(1.3);
    expect(orbitsUntil(s, 2, PRESSURE_LIMITS.red)).toBeLessThanOrEqual(1.7);
  });

  it("from a large leak, reaches red in about a quarter orbit", () => {
    const t = orbitsUntil(withLeak(built(), 3, "large"), 2, PRESSURE_LIMITS.red);
    expect(t).toBeGreaterThanOrEqual(0.2);
    expect(t).toBeLessThanOrEqual(0.35);
  });

  it("falls more slowly in a bigger network", () => {
    // Sealed off on its own, the life support module (40 m³) loses pressure far faster than the whole station (180 m³).
    const station = withLeak(built(), 3, "small");
    const sealed = run(station, { type: "toggle-hatch", hatch: between(station, 2, 3), seal: 3 });
    expect(orbitsUntil(sealed, 3, PRESSURE_LIMITS.red)).toBeLessThan(orbitsUntil(station, 3, PRESSURE_LIMITS.red) / 3);
  });

  it("closing a hatch confines the fall to the leak's side; the other side fills back up", () => {
    const station = advance(withLeak(built(), 3, "small"), 600);
    const low = pressureOf(station, 1);
    const sealed = advance(run(station, { type: "toggle-hatch", hatch: between(station, 2, 3), seal: 3 }), 300);
    expect(pressureOf(sealed, 3)).toBeLessThan(low);
    expect(pressureOf(sealed, 1)).toBeGreaterThan(low);
    expect(pressureOf(sealed, 2)).toBe(pressureOf(sealed, 1));
  });

  it("with the leak gone, fills back up to nominal over about half an orbit from red", () => {
    const patched: Station = { ...built(), pressure: { 1: PRESSURE_LIMITS.red - 0.1, 2: PRESSURE_LIMITS.red - 0.1, 3: PRESSURE_LIMITS.red - 0.1 } };
    expect(pressureOf(advance(patched, TICKS_PER_ORBIT / 2), 2)).toBe(NOMINAL_PRESSURE_KPA);
    expect(pressureOf(advance(patched, TICKS_PER_ORBIT / 4), 2)).toBeLessThan(NOMINAL_PRESSURE_KPA);
  });
});

describe("low pressure", () => {
  it("warns yellow then red", () => {
    const s = withLeak(built(), 3, "small");
    const yellow = advance(s, TICKS_PER_ORBIT * 0.7);
    expect(failureOf(yellow).warnings.find((w) => w.condition === "pressure" && w.moduleId === 2)?.level).toBe("yellow");
    const red = advance(s, TICKS_PER_ORBIT * 1.6);
    expect(failureOf(red).warnings.find((w) => w.condition === "pressure" && w.moduleId === 2)?.level).toBe("red");
  });

  it("at red, takes the module offline after the usual quarter orbit; crew sealed away from it are safe", () => {
    // Crew in the core, sealed off from the habitat and life support, which leak to red.
    const station = run(built(), { type: "crew", moduleId: 1, headcount: 2 });
    const safe = run(station, { type: "toggle-hatch", hatch: between(station, 1, 2), seal: 2 });
    const later = advance(withLeak(safe, 3, "large"), 900);
    expect(later.offline).toEqual(expect.arrayContaining([2, 3]));
    expect(later.modules.find((m) => m.id === 1)?.crew).toBe(2);
    expect(later.abandoned).toBe(false);
  });

  it("left untended with crew on the leaking network, abandons the station: nowhere they can reach is fit", () => {
    const station = run(built(), { type: "crew", moduleId: 2, headcount: 2 });
    const later = advance(withLeak(station, 3, "large"), 900);
    expect(later.abandoned).toBe(true);
    expect(later.abandonedBecause).toBe("pressure");
  });

  it("keeps crew from moving in", () => {
    const station = run(built(), { type: "crew", moduleId: 1, headcount: 1 });
    const hatch = between(station, 1, 2);
    // Seal the core off, leak the rest to red, then open up: crew can't go into a red module.
    const red = advance(withLeak(run(station, { type: "toggle-hatch", hatch, seal: 1 }), 3, "large"), 400);
    expect(applyCommand(red, { type: "move-crew", from: 1, to: 3 })).toMatchObject({ ok: false });
  });

  it("brings the module back online once it's filled up again", () => {
    const red = advance(withLeak(built(), 3, "large"), 900);
    expect(red.offline).toContain(2);
    const back = advance({ ...red, leaks: [] }, TICKS_PER_ORBIT);
    expect(back.offline).not.toContain(2);
  });
});

describe("the leak alert", () => {
  it("says how long until the part of the station losing air is red, and updates as hatches close", () => {
    const station = withLeak(built(), 3, "small");
    const [alert] = leakAlerts(station);
    expect(alert?.moduleIds).toEqual([1, 2, 3]);
    expect((alert?.ticksToRed ?? 0) / TICKS_PER_ORBIT).toBeCloseTo(1.5, 0);
    const sealed = run(station, { type: "toggle-hatch", hatch: between(station, 2, 3), seal: 3 });
    const [confined] = leakAlerts(sealed);
    expect(confined?.moduleIds).toEqual([3]);
    expect(confined?.ticksToRed ?? Infinity).toBeLessThan((alert?.ticksToRed ?? 0) / 3);
    expect(leakAlerts(built())).toEqual([]);
  });
});

describe("saves", () => {
  it("keep pressure and leaks; older saves load at nominal with no leaks", () => {
    const s = advance(withLeak(built(), 3, "small"), 200);
    const loaded = loadStation(saveStation(s));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(loaded.station.leaks).toEqual(s.leaks);
    expect(loaded.station.pressure).toEqual(s.pressure);
    const old = JSON.parse(saveStation(built()));
    delete old.station.pressure;
    delete old.station.leaks;
    const older = loadStation(JSON.stringify(old));
    if (!older.ok) throw new Error(older.message);
    expect(older.station.leaks).toEqual([]);
    expect(older.station.pressure).toEqual({});
  });
});

// Pillar 4 on Hard (#215): an offline module is on no network, but once patched it fills back up and recovers.
describe("on Hard", () => {
  it("brings a module offline from low pressure back online once it's patched", () => {
    const hard: Station = { ...built(), difficulty: "hard" };
    const red = advance(withLeak(hard, 3, "large"), 900);
    expect(red.offline).toContain(3);
    const back = advance({ ...red, leaks: [] }, 2 * TICKS_PER_ORBIT);
    expect(back.pressure[3]).toBeUndefined();
    expect(back.offline).not.toContain(3);
  });

  it("brings a module offline from smoke back online once its fire is out", () => {
    const hard: Station = { ...built(), difficulty: "hard" };
    // Smoke well into red, and nothing on the network to scrub it.
    const smoky = { ...hard, offline: [3], air: { ...hard.air, 3: { o2: 4, co2: 0, smoke: 0.1 } } };
    expect(failureOf(smoky).modules[3]?.warnings.some((w) => w.condition === "smoke" && w.level === "red")).toBe(true);
    const later = advance(smoky, 2 * TICKS_PER_ORBIT);
    expect(later.air[3]?.smoke ?? 0).toBeLessThan(0.01);
    expect(later.offline).not.toContain(3);
  });
});
