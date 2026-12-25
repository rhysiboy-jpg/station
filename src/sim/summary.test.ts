// What a list of saved games shows of a station (#355).
import { describe, expect, it } from "vitest";
import { advance, createCampaign, createStation, readSummary, saveStation, loadStation, summaryOf, TICKS_PER_ORBIT, type Station } from "./index";

describe("a saved game's summary (#355)", () => {
  it("says what a campaign is and how far it has got", () => {
    const station = { ...advance(createCampaign(3, "hard"), 5), tick: 4 * TICKS_PER_ORBIT };
    expect(summaryOf(station)).toEqual({ mission: station.mission, campaign: { chapter: 1, complete: false }, difficulty: "hard", orbitType: "LEO", orbit: 5, abandoned: false });
    const done: Station = { ...station, campaign: { ...station.campaign!, chapter: 6, complete: { orbits: 4 } as never } };
    expect(summaryOf(done).campaign).toEqual({ chapter: 6, complete: true });
    expect(summaryOf(createCampaign(3, "standard", "GEO")).orbitType).toBe("GEO");
  });

  it("says a sandbox is one, and that a station is abandoned", () => {
    expect(summaryOf(createStation())).toMatchObject({ campaign: null, difficulty: "standard", orbit: 1, abandoned: false });
    expect(summaryOf({ ...createStation(), abandoned: true, abandonedBecause: "co2" }).abandoned).toBe(true);
  });

  it("reads back what was kept, and refuses what isn't a summary", () => {
    const summary = summaryOf(createCampaign(3));
    expect(readSummary(JSON.parse(JSON.stringify(summary)), "game")).toEqual(summary);
    const broken = [null, {}, { ...summary, difficulty: "toString" }, { ...summary, orbit: 0 }, { ...summary, campaign: { chapter: "3", complete: false } }, { ...summary, mission: { ...summary.mission, symbol: "<b>" } }];
    for (const value of broken) expect(() => readSummary(value, "game"), JSON.stringify(value)).toThrow();
  });

  it("is the same for a station before and after it's saved", () => {
    const station = advance(createCampaign(8), 40);
    const loaded = loadStation(saveStation(station));
    expect(loaded.ok && summaryOf(loaded.station)).toEqual(summaryOf(station));
  });
});
