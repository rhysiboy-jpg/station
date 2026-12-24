// The station read once (#101): one set of readings per station value, each
// part worked out once, and never stale for a new station value.
import { describe, expect, it } from "vitest";
import { advance, campaignOf, connectionsOf, createCampaign, createStation, heatOf, knowReadings, lifeSupportOf, powerOf, stationReadings, type Station } from "./index";

describe("station readings", () => {
  it("are one set per station value, each part kept once worked out", () => {
    const s = createCampaign(1);
    const r = stationReadings(s);
    expect(stationReadings(s)).toBe(r);
    expect(r.power).toBe(r.power);
    expect(r.campaign).toBe(r.campaign);
    expect(r.station).toBe(s);
  });

  it("agree with the sim's own reports", () => {
    const s = advance(createCampaign(1), 30);
    const r = stationReadings(s);
    expect(r.power).toEqual(powerOf(s));
    expect(r.heat).toEqual(heatOf(s));
    expect(r.lifeSupport).toEqual(lifeSupportOf(s));
    expect(r.campaign).toEqual(campaignOf(s));
    expect(stationReadings(createStation()).campaign).toBeNull();
  });

  it("take what another thread has worked out about the station, instead of working it out again (#318)", () => {
    const s = advance(createCampaign(1), 30);
    const there = stationReadings(s);
    const here = structuredClone(s);
    const known = structuredClone({ power: there.power, failure: there.failure });
    knowReadings(here, known);
    expect(stationReadings(here).power).toBe(known.power);
    expect(powerOf(here)).toBe(known.power);
    expect(stationReadings(here).failure).toBe(known.failure);
    // The rest is worked out from it, the same as ever.
    expect(stationReadings(here).heat).toEqual(there.heat);
    expect(stationReadings(here).campaign).toEqual(there.campaign);
  });

  it("work out nothing for a campaign or a challenge that isn't there (#318)", () => {
    const { modules: _modules, ...rest } = createStation();
    const unreadable = Object.defineProperty({ ...rest }, "modules", { get: () => { throw new Error("worked something out"); } }) as Station;
    expect(stationReadings(unreadable).campaign).toBeNull();
    expect(stationReadings(unreadable).challenge).toBeNull();
    expect(() => stationReadings(unreadable).power).toThrow("worked something out");
  });

  it("are new for a new station value", () => {
    const s = createCampaign(1);
    const later = advance(s, 1);
    expect(stationReadings(later)).not.toBe(stationReadings(s));
    expect(stationReadings(later).campaign?.money).toBe(campaignOf(later)?.money);
  });

  it("layout is worked out once per layout, and again when it changes", () => {
    const s = createCampaign(1);
    expect(connectionsOf(s)).toBe(connectionsOf(advance(s, 1)));
    const moved = { ...s, modules: s.modules.slice(0, -1) };
    expect(connectionsOf(moved)).not.toBe(connectionsOf(s));
  });
});
