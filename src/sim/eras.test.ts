// Eras (#253, R29): Free play's world changes every 50 orbits, announced 10 ahead, in a seeded order.
import { describe, expect, it } from "vitest";
import { applyCommand, campaignOf, CHAPTERS, createCampaign, ERAS, launchWindowsAfter, launchWindowOrbits, loadStation, saveStation, sponsorName, sponsorsFor, TICKS_PER_ORBIT, vehiclePrice, type Station } from "./index";
import { stepAmbitions } from "./ambitions";
import { blocOf } from "./blocs";
import { stepBreakthroughs } from "./breakthroughs";
import { STORY_SPONSORS, type Contract, type EraId } from "./content";
import { contractById, type EndedContract } from "./contracts";
import { eraDeck, eraDebris, eraPaid, nthEra, stepEras, strikeTicks, strikeWords, type EraState } from "./eras";
import { capabilityOf } from "./generator";
import type { PowerReport } from "./power";
import { afterSteps, programmeStep } from "./programmes";

const ORBIT = TICKS_PER_ORBIT;
const campaign = (s: Station) => s.campaign as NonNullable<Station["campaign"]>;
const NO_POWER = { modules: {} } as unknown as PowerReport;

function freePlay(difficulty: Station["difficulty"] = "standard", seed = 1): Station {
  const s = { ...createCampaign(seed, difficulty), tick: 300 * ORBIT };
  const done: Station = {
    ...s,
    campaign: {
      ...campaign(s),
      chapter: CHAPTERS.length,
      money: 5000,
      complete: { orbits: 300, difficulty, orbit: "LEO", seed, money: 100, peakInterest: 80, contracts: 40, breakthroughs: [], favoured: [] },
    },
  };
  const r = applyCommand(done, { type: "carry-on" });
  if (!r.ok) throw new Error(r.message);
  return r.station;
}

const eras = (s: Station) => campaign(s).late?.eras as EraState;
const at = (s: Station, tick: number): Station => stepEras({ ...s, tick });
/** The station with this era running, begun `orbitsIn` orbits ago. */
function running(s: Station, id: EraId, orbitsIn = 0, bloc?: "aster" | "talon"): Station {
  const from = s.tick - orbitsIn * ORBIT;
  const late = campaign(s).late as NonNullable<NonNullable<Station["campaign"]>["late"]>;
  return { ...s, campaign: { ...campaign(s), late: { ...late, eras: { current: { id, at: from, until: from + ERAS.orbits * ORBIT, ...(bloc ? { bloc } : {}) }, next: { id: "launch-boom", at: from + 60 * ORBIT }, drawn: 2 } } } };
}

describe("Eras (#253)", () => {
  it("are in data: six of 50 orbits each, announced 10 ahead, with quiet gaps of 0 to 20 orbits", () => {
    expect(ERAS.deck.map((e) => e.id)).toEqual(["launch-boom", "launch-slump", "bloc-ascendant", "debris-season", "science-rush", "supply-strike"]);
    expect(ERAS).toMatchObject({ orbits: 50, warningOrbits: 10, gapOrbits: { min: 0, max: 20 } });
  });

  it("start with Free play: the first is 10 orbits off and announced at once, in news and Mission", () => {
    const s = freePlay();
    expect(eras(s).next.at).toBe(310 * ORBIT);
    const announced = at(s, s.tick);
    expect(eras(announced).next.announced).toBe(true);
    expect(campaign(announced).news.at(-1)?.text).toMatch(/^Mission control: in 10 orbits, a /);
    expect(campaignOf(announced)?.eras).toMatchObject({ current: null, next: { inOrbits: 10 } });
    expect(campaignOf(createCampaign(1))?.eras).toBeNull();
  });

  it("begin, run 50 orbits and end, with the next drawn after a quiet gap and announced 10 orbits before it", () => {
    let s = at(freePlay(), 300 * ORBIT);
    const first = eras(s).next.id;
    s = at(s, 310 * ORBIT);
    expect(eras(s).current).toMatchObject({ id: first, at: 310 * ORBIT, until: 360 * ORBIT });
    expect(campaignOf(s)?.eras?.current?.orbitsLeft).toBe(50);
    const next = eras(s).next;
    expect(next.id).not.toBe(first);
    expect(next.at - 360 * ORBIT).toBeGreaterThanOrEqual(0);
    expect(next.at - 360 * ORBIT).toBeLessThanOrEqual(20 * ORBIT);
    expect(next.announced).toBeUndefined();
    // Not shown in Mission until it's announced.
    expect(campaignOf(s)?.eras?.next).toBeNull();
    s = at(s, 360 * ORBIT);
    expect(eras(s).current).toBeUndefined();
    expect(campaign(s).news.some((n) => n.text.startsWith("The ") && n.text.includes("is over."))).toBe(true);
    s = at(s, next.at - 10 * ORBIT);
    expect(eras(s).next.announced).toBe(true);
  });

  it("come in a seeded order: the same seed gives the same eras, never the same twice in a row, and never two at once", () => {
    const order = (seed: number) => Array.from({ length: 24 }, (_, n) => nthEra(seed, "standard", n));
    expect(order(1)).toEqual(order(1));
    expect(order(1)).not.toEqual(order(2));
    for (const seed of [1, 2, 3, 7]) {
      const o = order(seed);
      for (let i = 1; i < o.length; i++) expect(o[i]).not.toBe(o[i - 1]);
      // Every pass through the deck has each era once.
      expect(new Set(o.slice(0, 6)).size).toBe(6);
    }
    // Played through: an era only begins once the one before has ended.
    let s = freePlay();
    for (let orbit = 300; orbit < 600; orbit += 1) {
      const before = eras(s).current;
      s = at(s, orbit * ORBIT);
      const now = eras(s).current;
      if (now && before && now !== before && now.id !== before.id) expect(before.until).toBeLessThanOrEqual(now.at);
    }
  });

  it("on Easy, leave out the debris season and the supply strike", () => {
    expect(eraDeck("easy").map((e) => e.id)).toEqual(["launch-boom", "launch-slump", "bloc-ascendant", "science-rush"]);
    expect(eraDeck("standard")).toHaveLength(6);
    const easy = Array.from({ length: 30 }, (_, n) => nthEra(1, "easy", n));
    expect(easy).not.toContain("debris-season");
    expect(easy).not.toContain("supply-strike");
  });

  it("change launch prices in a boom or a slump, only while it runs", () => {
    const s = freePlay();
    const base = vehiclePrice("light-cargo", campaign(s), s);
    expect(vehiclePrice("light-cargo", campaign(running(s, "launch-boom")), s)).toBeCloseTo(base * 0.7);
    expect(vehiclePrice("light-cargo", campaign(running(s, "launch-slump")), s)).toBeCloseTo(base * 1.4);
    const over = at(running(s, "launch-boom", 0), s.tick + 50 * ORBIT);
    expect(vehiclePrice("light-cargo", campaign(over), over)).toBeCloseTo(base);
  });

  it("bring debris strikes twice as often in a debris season", () => {
    const s = freePlay();
    expect(eraDebris(campaign(s))).toBe(1);
    expect(eraDebris(campaign(running(s, "debris-season")))).toBe(2);
  });

  it("change contract pay as offers are drawn: one bloc's 1.5× in its ascendant, experiments 2× and others 0.8× in a science rush", () => {
    const s = freePlay();
    const c = campaign(s);
    const named = sponsorsFor(1)
      .filter((x) => x.kind !== "company" && x.tier !== "local")
      .map((x) => sponsorName(x))
      .filter((n) => !(n in STORY_SPONSORS));
    const aster = named.find((n) => blocOf(c, n) === "aster") as string;
    const talon = named.find((n) => blocOf(c, n) === "talon") as string;
    const work = { ...contractById("cool-flames"), reward: { money: 10, publicInterest: 2 } };
    const ascendant = campaign(running(s, "bloc-ascendant", 0, "aster"));
    expect(eraPaid(ascendant, { ...work, sponsor: aster }).reward).toEqual({ money: 15, publicInterest: 2 });
    expect(eraPaid(ascendant, { ...work, sponsor: talon }).reward.money).toBe(10);
    const rush = campaign(running(s, "science-rush"));
    const experiment = { ...work, experiment: {} as NonNullable<Contract["experiment"]> };
    expect(eraPaid(rush, experiment).reward.money).toBe(20);
    expect(eraPaid(rush, { ...work, experiment: undefined }).reward.money).toBe(8);
    // No era: as drawn.
    expect(eraPaid(c, work)).toBe(work);
  });

  it("change every sum of money a contract can pay, once, and nothing else (#313)", () => {
    const rush = campaign(running(freePlay(), "science-rush"));
    const k: Contract = {
      ...contractById("cool-flames"),
      experiment: undefined,
      reward: { money: 10, publicInterest: 2 },
      penalty: { money: 5, publicInterest: 1 },
      bonus: { for: "speed", money: 2, publicInterest: 1 },
      retainer: { perOrbit: 1 },
      complication: { kind: "addon", at: 0.5, text: "More.", orbits: 1, reward: { money: 5, publicInterest: 1 } },
      rewardChoices: [
        { kind: "money", money: 10 },
        { kind: "interest", publicInterest: 4 },
        { kind: "discount", unlock: "greenhouse", money: 10 },
        { kind: "launch", credit: 10 },
        { kind: "prototype", equipment: "battery", money: 10 },
        { kind: "module", module: "lab", money: 10 },
      ],
    };
    expect(eraPaid(rush, k)).toEqual({
      ...k,
      reward: { money: 8, publicInterest: 2 },
      bonus: { for: "speed", money: 1.6, publicInterest: 1 },
      retainer: { perOrbit: 0.8 },
      complication: { ...k.complication, reward: { money: 4, publicInterest: 1 } },
      rewardChoices: [
        { kind: "money", money: 8 },
        { kind: "interest", publicInterest: 4 },
        { kind: "discount", unlock: "greenhouse", money: 10 },
        { kind: "launch", credit: 10 },
        { kind: "prototype", equipment: "battery", money: 8 },
        { kind: "module", module: "lab", money: 8 },
      ],
    });
  });

  it("change the pay of a programme's next step and a Breakthrough programme's, as they're offered (#313)", () => {
    const s = freePlay();
    const rush = running(s, "science-rush");
    const cap = capabilityOf(s);
    const met = { contract: programmeStep("meridian-link", 0, cap, 1, 1), met: true, text: "", money: 0, publicInterest: 0, runId: 1 } as unknown as EndedContract;
    const next = (from: Station) => campaign(afterSteps(from, [met], cap)).board.find((o) => o.contract.programme?.step === 1)?.contract as Contract;
    const usual = next(s);
    expect(next(rush).reward.money).toBeCloseTo(usual.reward.money * (usual.experiment ? 2 : 0.8), 1);
    const steps = (from: Station) => campaign(stepBreakthroughs({ ...from, campaign: { ...campaign(from), board: [], breakthrough: { rest: {}, delivered: [] } } })).board.map((o) => o.contract.reward.money);
    expect(steps(s).length).toBeGreaterThan(0);
    expect(steps(rush)).toEqual(steps(s).map((m) => m * 2));
  });

  it("hold cargo launches through a supply strike: the planner refuses one and says why; crew launches still fly", () => {
    const s = freePlay();
    // The era's 21st orbit begins once 20 are done: the strike runs from now for 8 orbits (#315).
    const striking = running(s, "supply-strike", 20);
    expect(strikeTicks(campaign(striking))).toEqual({ from: striking.tick, until: striking.tick + 8 * ORBIT });
    // Orbits are numbered from 1, as everywhere in the game: this is orbit 301.
    expect(strikeWords(campaign(striking))).toContain("from orbit 301 to orbit 308");
    const [window] = launchWindowsAfter(striking.tick, 3, launchWindowOrbits(striking));
    const cargo = applyCommand(striking, { type: "order-launch", vehicle: "light-cargo", window: window as number, manifest: { equipment: {}, food: 10, water: 0 } });
    expect(cargo).toMatchObject({ ok: false, reason: "supply-strike", message: expect.stringContaining("on strike") });
    // Before the strike, the same booking goes.
    expect(applyCommand(running(s, "supply-strike", 0), { type: "order-launch", vehicle: "light-cargo", window: window as number, manifest: { equipment: {}, food: 10, water: 0 } }).ok).toBe(true);
    // A cargo launch already booked for a window in the strike waits until after it.
    const booked = { ...striking, campaign: { ...campaign(striking), launches: [{ id: 99, vehicle: "light-cargo" as const, window: striking.tick, manifest: { equipment: {}, food: 10, water: 0 }, paid: 40 }] } };
    const held = stepEras(booked);
    expect(campaign(held).launches[0]?.window).toBeGreaterThanOrEqual(striking.tick + 8 * ORBIT);
    expect(campaign(held).news.at(-1)?.text).toContain(`supply strike holds a cargo launch on the ground until orbit ${(campaign(held).launches[0]?.window ?? 0) / ORBIT + 1}.`);
  });

  it("Weathered it: met by a debris season with no module offline, and missed if one goes offline", () => {
    const s = running(freePlay(), "debris-season", 0);
    const end = s.tick + 50 * ORBIT;
    const weathered = stepAmbitions(at(s, end), NO_POWER);
    expect(eras(weathered).weathered).toBe(1);
    expect(campaign(weathered).late?.met.map((m) => m.id)).toEqual(["weathered-it"]);

    const id = s.modules[0]?.id as number;
    const spoiled = at({ ...s, offline: [id] }, s.tick + ORBIT);
    expect(eras(spoiled).current?.spoiled).toBe(true);
    expect(campaignOf(spoiled)?.ambitions.find((a) => a.id === "weathered-it")?.progress).toBe("a module went offline this season");
    const missed = stepAmbitions(at({ ...spoiled, offline: [] }, end), NO_POWER);
    expect(eras(missed).weathered).toBeUndefined();
    expect(campaign(missed).late?.met).toEqual([]);
    // On Easy there are none to weather.
    expect(campaignOf(freePlay("easy"))?.ambitions.find((a) => a.id === "weathered-it")?.progress).toBe("no debris seasons on Easy");
  });

  it("are kept in saves; a Free play save from before them gets its first era 10 orbits on", () => {
    const s = at(running(freePlay(), "bloc-ascendant", 5, "talon"), 305 * ORBIT);
    const back = loadStation(saveStation(s));
    if (!back.ok) throw new Error(back.message);
    expect(eras(back.station)).toEqual(eras(s));

    const late = campaign(s).late as NonNullable<NonNullable<Station["campaign"]>["late"]>;
    const { eras: _e, ...older } = late;
    const loaded = loadStation(saveStation({ ...s, tick: 320 * ORBIT, campaign: { ...campaign(s), late: older } }));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(eras(loaded.station).next.at).toBe(330 * ORBIT);
  });
});
