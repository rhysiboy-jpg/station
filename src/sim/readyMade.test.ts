import { beforeAll, describe, expect, it } from "vitest";
import { advance, failureOf, loadStation, MODULE_TYPES, powerOf, readyMadeStation, saveStation, TICKS_PER_ORBIT, type Station } from "./index";

describe("the ready-made station (#362)", () => {
  let station: Station;
  beforeAll(() => {
    // Throws if any of the player's own rules refuses a part of it.
    station = readyMadeStation();
  });

  it("shows off a good variety of modules, finished and lived in", () => {
    const types = new Set(station.modules.map((m) => m.type));
    expect(types.size).toBeGreaterThanOrEqual(11);
    expect(station.modules.length).toBeGreaterThanOrEqual(18);
    for (const m of station.modules) expect(m.slots, MODULE_TYPES[m.type].name).not.toContain(null);
    const sum = (of: (m: Station["modules"][number]) => number) => station.modules.reduce((total, m) => total + of(m), 0);
    const crew = sum((m) => m.crew);
    expect(crew).toBeGreaterThanOrEqual(4);
    // A way home for everyone.
    expect(sum((m) => MODULE_TYPES[m.type].seats)).toBeGreaterThanOrEqual(crew);
  });

  it("saves and loads as any other station does", () => {
    expect(loadStation(saveStation(station))).toMatchObject({ ok: true, station: { modules: station.modules } });
  });

  it("works: once its batteries have charged, nothing on it is short, too hot or stale", () => {
    let now = advance(station, 7 * TICKS_PER_ORBIT);
    for (let i = 0; i < 24; i++) {
      now = advance(now, TICKS_PER_ORBIT / 24);
      expect(failureOf(now).warnings, `a warning ${i}/24 of the way round`).toEqual([]);
      expect(powerOf(now).supplied).toBe(true);
    }
    expect(now.offline).toEqual([]);
    expect(now.modules.reduce((total, m) => total + m.crew, 0)).toBe(station.modules.reduce((total, m) => total + m.crew, 0));
  });
});
