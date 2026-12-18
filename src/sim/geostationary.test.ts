// Geostationary orbit (#245, rule R27): the same campaign with a different economy. Each orbit type's numbers
// come from its data alone, on top of the difficulty's; low Earth orbit is all ones.
import { describe, expect, it } from "vitest";
import {
  CAMPAIGN_START,
  CONTRACT_TEMPLATES,
  createCampaign,
  createStation,
  dayTicks,
  DIFFICULTIES,
  fatigueThreshold,
  FATIGUE,
  fillBoard,
  hasEclipse,
  LAUNCH_VEHICLES,
  launchWindowOrbits,
  loadStation,
  orbitOf,
  ORBITS,
  saveStation,
  stepDebris,
  TICKS_PER_ORBIT,
  vehiclePrice,
  type Station,
} from "./index";
import { heatFlows } from "./heat";
import { powerReport } from "./power";
import { templatesFor } from "./generator";
import { hostWaitOrbits } from "./hosting";

const campaign = (s: Station) => s.campaign as NonNullable<Station["campaign"]>;

describe("orbit types", () => {
  it("leave low Earth orbit at today's values", () => {
    expect(ORBITS.LEO).toMatchObject({ launchPrice: 1, launchWindows: 1, startingMoney: 1, dayFraction: 0.6, radiators: 1, fatigue: 1, debris: 1, relays: false, briefing: [] });
  });

  it("make geostationary dearer and rarer to launch to, sunnier, hotter, more tiring and cleaner", () => {
    const geo = ORBITS.GEO;
    expect(geo).toMatchObject({ launchPrice: 2, launchWindows: 4, startingMoney: 2, dayFraction: 1, fatigue: 1.5, debris: 0.5, relays: true });
    expect(geo.radiators).toBeCloseTo(0.8, 9);
  });

  it("is low Earth orbit unless chosen, kept by the station, saved and loaded", () => {
    expect(createCampaign(1).orbit).toBe("LEO");
    expect(createStation().orbit).toBe("LEO");
    const geo = createCampaign(1, "hard", "GEO");
    expect(geo).toMatchObject({ orbit: "GEO", difficulty: "hard" });
    const loaded = loadStation(saveStation(geo));
    expect(loaded.ok && loaded.station.orbit).toBe("GEO");
  });

  it("starts geostationary with twice the money", () => {
    expect(campaign(createCampaign(1)).money).toBe(CAMPAIGN_START.money);
    expect(campaign(createCampaign(1, "standard", "GEO")).money).toBe(CAMPAIGN_START.money * 2);
  });

  it("prices launches twice as high, on top of the difficulty", () => {
    for (const difficulty of ["easy", "standard", "hard"] as const) {
      expect(vehiclePrice("light-cargo", null, { difficulty, orbit: "GEO" })).toBeCloseTo(LAUNCH_VEHICLES["light-cargo"].price * DIFFICULTIES[difficulty].launchPrice * 2, 9);
    }
  });

  it("spaces launch windows 8 orbits apart on Standard, 4 times the difficulty's", () => {
    expect(launchWindowOrbits({ difficulty: "standard", orbit: "GEO" })).toBe(8);
    expect(launchWindowOrbits({ difficulty: "hard", orbit: "GEO" })).toBe(DIFFICULTIES.hard.launchWindowOrbits * 4);
    expect(campaign(createCampaign(1, "standard", "GEO")).launches).toEqual([]);
  });

  it("gives a Host contract the extra wait for geostationary's windows, and none in low Earth orbit", () => {
    expect(hostWaitOrbits({ difficulty: "standard", orbit: "LEO" })).toBe(0);
    expect(hostWaitOrbits({ difficulty: "hard", orbit: "LEO" })).toBe(0);
    expect(hostWaitOrbits({ difficulty: "standard", orbit: "GEO" })).toBe(6);
  });

  it("has no Eclipse in geostationary: every tick is day", () => {
    const geo = createCampaign(1, "standard", "GEO");
    expect(hasEclipse(geo)).toBe(false);
    expect(dayTicks(geo)).toBe(TICKS_PER_ORBIT);
    for (let t = 0; t < TICKS_PER_ORBIT; t += 50) expect(orbitOf({ ...geo, tick: t }).phase).toBe("day");
    const leo = createCampaign(1);
    expect(hasEclipse(leo)).toBe(true);
    expect(orbitOf({ ...leo, tick: TICKS_PER_ORBIT - 1 }).phase).toBe("eclipse");
  });

  it("makes radiators reject four fifths as much in geostationary", () => {
    const leo = createCampaign(1);
    const geo = { ...leo, orbit: "GEO" as const };
    const capacity = (s: Station) => heatFlows(s, powerReport(s, false), false).networks.reduce((sum, n) => sum + n.capacity, 0);
    expect(capacity(leo)).toBeGreaterThan(0);
    expect(capacity(geo)).toBeCloseTo(capacity(leo) * 0.8, 9);
  });

  it("brings Fatigue on 1.5 times as fast", () => {
    expect(fatigueThreshold(createCampaign(1))).toBe(FATIGUE.orbits.standard);
    expect(fatigueThreshold(createCampaign(1, "standard", "GEO"))).toBe(Math.round(FATIGUE.orbits.standard / 1.5));
  });

  it("halves the paced Debris strikes", () => {
    const strikes = (orbit: Station["orbit"]) => {
      const c = createCampaign(1, "standard", orbit);
      let s: Station = { ...c, campaign: { ...campaign(c), chapter: 3, attitude: "east" } };
      let n = 0;
      for (let t = 0; t < 120 * TICKS_PER_ORBIT; t++) {
        const before = campaign(s).news.length;
        s = stepDebris({ ...s, tick: s.tick + 1 });
        if (campaign(s).news.length > before && campaign(s).news.at(-1)?.text.startsWith("Debris")) n++;
      }
      return n;
    };
    const leo = strikes("LEO");
    const geo = strikes("GEO");
    expect(geo).toBeGreaterThan(0);
    expect(geo).toBeLessThan(leo * 0.75);
  });

  it("says what's different in chapter 1's briefing, only in geostationary", async () => {
    const { campaignOf } = await import("./index");
    const leo = campaignOf(createCampaign(1));
    const geo = campaignOf(createCampaign(1, "standard", "GEO"));
    expect(geo?.briefing.slice(0, leo?.briefing.length)).toEqual(leo?.briefing);
    expect(geo?.briefing.slice(leo?.briefing.length)).toEqual(ORBITS.GEO.briefing);
    expect(geo?.briefing.join(" ")).toMatch(/geostationary/);
  });
});

describe("Relay contracts", () => {
  const relays = CONTRACT_TEMPLATES.filter((t) => t.orbit === "GEO");

  it("are Service contracts on spare antenna downlink, drawn only in geostationary", () => {
    expect(relays.length).toBeGreaterThan(0);
    for (const t of relays) {
      expect(t.work).toBe("service");
      expect(t.demands).toEqual([{ kind: "spareDownlink" }]);
    }
    for (let chapter = 1; chapter <= 6; chapter++) {
      expect(templatesFor(chapter).some((t) => t.orbit === "GEO")).toBe(false);
      expect(templatesFor(chapter, "GEO").filter((t) => t.orbit === "GEO")).toEqual(relays.filter((t) => t.fromChapter <= chapter));
    }
  });

  it("turn up on geostationary boards, and never in low Earth orbit", () => {
    const drawn = (orbit: Station["orbit"]) => {
      const seen = new Set<string>();
      for (let seed = 1; seed <= 40; seed++) {
        let s = createCampaign(seed, "standard", orbit);
        for (let orbitNo = 0; orbitNo < 6; orbitNo++) {
          s = { ...s, tick: s.tick + TICKS_PER_ORBIT, campaign: { ...campaign(s), ...fillBoard(s, "orbit") } };
          for (const o of campaign(s).board) seen.add(o.contract.template ?? o.contract.id);
        }
      }
      return seen;
    };
    expect(drawn("GEO").has("relay")).toBe(true);
    expect(drawn("LEO").has("relay")).toBe(false);
  });

  it("are judged by their hold on spare downlink", async () => {
    const { holdReading } = await import("./challenge");
    const start = createCampaign(1, "standard", "GEO");
    const truss = start.modules.find((m) => m.type === "truss");
    const withAntenna: Station = {
      ...start,
      modules: start.modules.map((m) => (m === truss ? { ...m, hardpoints: ["solar-panel", "solar-panel", "antenna", "radiator"] as typeof m.hardpoints } : m)),
    };
    const power = powerReport(withAntenna, false);
    expect(holdReading(withAntenna, { kind: "spareDownlink", atLeast: 3 }, power)).toEqual({ value: 3, met: true });
    expect(holdReading(withAntenna, { kind: "spareDownlink", atLeast: 6 }, power).met).toBe(false);
    expect(holdReading(start, { kind: "spareDownlink", atLeast: 3 }, powerReport(start, false))).toEqual({ value: 0, met: false });
  });
});
