// The station read once (#101): one set of readings per station value, each
// part worked out once, and never stale for a new station value.
import { describe, expect, it } from "vitest";
import { advance, campaignOf, connectionsOf, createCampaign, createStation, heatOf, lifeSupportOf, powerOf, stationReadings } from "./index";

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
