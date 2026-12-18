// Difficulty in the campaign (#244, ADR 0006): a campaign is started on Easy, Standard or Hard and keeps it.
// Each level scales funding, launch prices and windows, debris, failures from wear, bursts, world events and
// the warning grace, from the difficulty data alone; Standard is all ones.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  burstChancePerOrbit,
  campaignOf,
  createCampaign,
  DIFFICULTIES,
  failureChancePerOrbit,
  LAUNCH_VEHICLES,
  loadStation,
  offlineAfterTicks,
  OFFLINE_AFTER_TICKS,
  saveStation,
  stepDebris,
  TICKS_PER_ORBIT,
  vehiclePrice,
  type Difficulty,
  type Station,
} from "./index";

const campaign = (s: Station) => s.campaign as NonNullable<Station["campaign"]>;
const LEVELS: Difficulty[] = ["easy", "standard", "hard"];

describe("a campaign's difficulty", () => {
  it("is Standard unless chosen, and kept by the station", () => {
    expect(createCampaign(1).difficulty).toBe("standard");
    for (const d of LEVELS) expect(createCampaign(1, d).difficulty).toBe(d);
  });

  it("can't be changed once the campaign has started", () => {
    const result = applyCommand(createCampaign(1, "easy"), { type: "difficulty", difficulty: "hard" });
    expect(result).toMatchObject({ ok: false, message: "A campaign keeps the difficulty it was started on." });
  });

  it("is saved and loaded", () => {
    const loaded = loadStation(saveStation(createCampaign(3, "easy")));
    expect(loaded.ok && loaded.station.difficulty).toBe("easy");
  });

  it("leaves Standard at today's values", () => {
    const s = DIFFICULTIES.standard;
    expect([s.funding, s.launchPrice, s.debris, s.failures, s.bursts]).toEqual([1, 1, 1, 1, 1]);
    expect(s.offlineAfterTicks).toBe(OFFLINE_AFTER_TICKS);
    expect(s.worldEvents).toBe(true);
  });

  it("is easier on Easy and harder on Hard, lever by lever", () => {
    const { easy: e, standard: s, hard: h } = DIFFICULTIES;
    expect(e.funding).toBeGreaterThan(s.funding);
    expect(h.funding).toBeLessThan(s.funding);
    expect(e.launchPrice).toBeLessThan(s.launchPrice);
    expect(h.launchPrice).toBeGreaterThan(s.launchPrice);
    expect(h.launchWindowOrbits).toBeGreaterThan(s.launchWindowOrbits);
    expect(e.offlineAfterTicks).toBeGreaterThan(s.offlineAfterTicks);
    expect(h.offlineAfterTicks).toBeLessThanOrEqual(s.offlineAfterTicks);
    expect(e.interestFade).toBeLessThan(s.interestFade);
    expect([e.debris, e.failures, e.bursts, e.crossingStrikes.max]).toEqual([0, 0, 0, 0]);
    expect(h.debris).toBeGreaterThan(s.debris);
    expect(h.failures).toBeGreaterThan(s.failures);
    expect(h.crossingStrikes.max).toBeGreaterThan(s.crossingStrikes.max);
    expect(e.worldEvents).toBe(false);
    expect(h.offlineCutsNetworks).toBe(true);
  });
});

describe("each lever", () => {
  it("scales funding at each orbit's end", () => {
    const paid = (d: Difficulty) => campaignOf(advance(createCampaign(1, d), TICKS_PER_ORBIT))?.ledger.at(-1)?.lines?.find((l) => l.source === "funding")?.amount;
    const standard = paid("standard") ?? 0;
    expect(standard).toBeGreaterThan(0);
    expect(paid("easy")).toBeCloseTo(standard * DIFFICULTIES.easy.funding, 6);
    expect(paid("hard")).toBeCloseTo(standard * DIFFICULTIES.hard.funding, 6);
    expect(campaignOf(createCampaign(1, "hard"))?.fundingScale).toBe(DIFFICULTIES.hard.funding);
  });

  it("scales a vehicle's price, and the money an order takes", () => {
    expect(vehiclePrice("light-cargo", null, { difficulty: "hard", orbit: "LEO" })).toBeCloseTo(LAUNCH_VEHICLES["light-cargo"].price * DIFFICULTIES.hard.launchPrice, 9);
    const spent = (d: Difficulty) => {
      const s = createCampaign(1, d);
      const window = campaignOf(s)?.windows[0] as number;
      const r = applyCommand(s, { type: "order-launch", vehicle: "light-cargo", window, manifest: { equipment: {}, food: 10, water: 0 } });
      if (!r.ok) throw new Error(r.message);
      return campaign(s).money - campaign(r.station).money;
    };
    expect(spent("hard") - spent("standard")).toBeCloseTo(LAUNCH_VEHICLES["light-cargo"].price * (DIFFICULTIES.hard.launchPrice - 1), 6);
    expect(spent("easy")).toBeLessThan(spent("standard"));
  });

  it("spaces launch windows by the difficulty", () => {
    for (const d of LEVELS) {
      const windows = campaignOf(createCampaign(1, d))?.windows ?? [];
      expect(windows[1]! - windows[0]!).toBe(DIFFICULTIES[d].launchWindowOrbits * TICKS_PER_ORBIT);
    }
    const s = createCampaign(1, "hard");
    const r = applyCommand(s, { type: "order-launch", vehicle: "light-cargo", window: 2 * TICKS_PER_ORBIT, manifest: { equipment: {}, food: 10, water: 0 } });
    expect(r).toMatchObject({ ok: false, reason: "no-window", message: expect.stringContaining("every 3 orbits") });
  });

  it("gives Easy no paced debris strikes, and Hard more than Standard", () => {
    const strikes = (d: Difficulty) => {
      const c = createCampaign(1, d);
      let s: Station = { ...c, campaign: { ...campaign(c), chapter: 3, attitude: "east" } };
      let n = 0;
      for (let t = 0; t < 60 * TICKS_PER_ORBIT; t++) {
        const before = campaign(s).news.length;
        s = stepDebris({ ...s, tick: s.tick + 1 });
        if (campaign(s).news.length > before && campaign(s).news.at(-1)?.text.startsWith("Debris")) n++;
      }
      return n;
    };
    expect(strikes("easy")).toBe(0);
    expect(strikes("hard")).toBeGreaterThan(strikes("standard"));
  });

  it("scales failures from wear and battery bursts", () => {
    expect(failureChancePerOrbit(0.9, DIFFICULTIES.easy.failures)).toBe(0);
    expect(failureChancePerOrbit(0.9, DIFFICULTIES.hard.failures)).toBeCloseTo(failureChancePerOrbit(0.9) * DIFFICULTIES.hard.failures, 9);
    expect(burstChancePerOrbit(0.5, 30, DIFFICULTIES.easy.bursts)).toBe(0);
  });

  it("sets the warning grace before a red module goes offline", () => {
    for (const d of LEVELS) expect(offlineAfterTicks(createCampaign(1, d))).toBe(DIFFICULTIES[d].offlineAfterTicks);
  });
});
