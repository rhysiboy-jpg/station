import { beforeEach, describe, expect, it } from "vitest";
import type { CampaignRecord } from "../sim";
import { bestLine, campaignBestFor, geostationaryOpen, recordCampaign, recordRows } from "./campaignComplete";

const record: CampaignRecord = { orbits: 244, difficulty: "standard", seed: 1, money: 108, peakInterest: 99.4, contracts: 41, breakthroughs: ["aster"], favoured: ["aster", "talon"] };

describe("Campaign complete's record (#243)", () => {
  it("lists the run in words", () => {
    expect(recordRows(record)).toEqual([
      { label: "Orbits", value: "244" },
      { label: "Difficulty", value: "Standard" },
      { label: "Orbit", value: "Low Earth orbit" },
      { label: "Seed", value: "1" },
      { label: "Money at the end", value: "$108.0M" },
      { label: "Peak public interest", value: "99" },
      { label: "Contracts completed", value: "41" },
      { label: "Breakthroughs", value: "Aster Accord" },
      { label: "Favoured", value: "Aster Accord, Talon Compact" },
    ]);
    expect(recordRows({ ...record, breakthroughs: [], favoured: [] }).slice(-2).map((r) => r.value)).toEqual(["none", "none"]);
  });

  it("adds Free play's orbits and the Ambitions met, with their orbits, once Free play has begun (#252)", () => {
    expect(recordRows({ ...record, freePlayOrbits: 0, ambitions: [] }).slice(-2)).toEqual([
      { label: "Orbits in Free play", value: "0" },
      { label: "Ambitions met", value: "none yet" },
    ]);
    expect(recordRows({ ...record, freePlayOrbits: 80, ambitions: [{ id: "full-house", orbit: 260 }, { id: "even-hand", orbit: 301 }] }).at(-1)?.value).toBe("Full house (orbit 260), Even hand (orbit 301)");
  });

  describe("bests per difficulty, fewest orbits", () => {
    const store = new Map<string, string>();
    beforeEach(() => {
      store.clear();
      globalThis.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } as Storage;
    });

    it("keeps the first, then only a faster one, each difficulty on its own", () => {
      expect(campaignBestFor("standard")).toBeUndefined();
      expect(recordCampaign(record)).toBe(true);
      expect(recordCampaign({ ...record, orbits: 250 })).toBe(false);
      expect(campaignBestFor("standard")).toBe(244);
      expect(recordCampaign({ ...record, orbits: 230 })).toBe(true);
      expect(campaignBestFor("standard")).toBe(230);
      expect(campaignBestFor("hard")).toBeUndefined();
      expect(recordCampaign({ ...record, difficulty: "hard", orbits: 300 })).toBe(true);
      expect(campaignBestFor("standard")).toBe(230);
    });

    it("keeps geostationary's bests apart from low Earth orbit's (#245), and the first opens it", () => {
      expect(geostationaryOpen()).toBe(false);
      expect(recordCampaign(record)).toBe(true);
      expect(geostationaryOpen()).toBe(true);
      expect(campaignBestFor("standard", "GEO")).toBeUndefined();
      expect(recordCampaign({ ...record, orbit: "GEO", orbits: 280 })).toBe(true);
      expect(campaignBestFor("standard", "GEO")).toBe(280);
      expect(campaignBestFor("standard")).toBe(244);
      expect(bestLine({ ...record, orbit: "GEO" }, false, 280)).toBe("Your best on Standard in geostationary orbit is 280 orbits.");
    });

    it("says whether it's a best", () => {
      expect(bestLine(record, true, undefined)).toBe("Your first campaign on Standard: 244 orbits is the one to beat.");
      expect(bestLine(record, true, 260)).toBe("A new best on Standard: 244 orbits, down from 260.");
      expect(bestLine(record, false, 230)).toBe("Your best on Standard is 230 orbits.");
    });
  });
});
