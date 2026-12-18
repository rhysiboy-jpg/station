// The Exercise kit (#254, R30): Free play's first unlock. Enough kits for everyone aboard slow Fatigue to 0.75×;
// a kit in use disturbs the lab it's in, or labs joined to its module.
import { describe, expect, it } from "vitest";
import { advance, applyCommand, campaignOf, CHAPTERS, createCampaign, EQUIPMENT_TYPES, equipmentUnlocked, EXERCISE, FATIGUE, isFatigued, labDisturbance, loadStation, saveStation, TICKS_PER_ORBIT, type Station } from "./index";
import { stepAmbitions } from "./ambitions";
import { REPAIR_SPARES } from "./content";
import { wears } from "./wear";
import { exerciseNow, fatigueRate, stepFatigue } from "./fatigue";
import { powerReport, type PowerReport } from "./power";
import type { PlacedModule } from "./station";

const ORBIT = TICKS_PER_ORBIT;
const campaign = (s: Station) => s.campaign as NonNullable<Station["campaign"]>;
// The starting station: docking hub (1), truss (2) north of the hub, habitat (3) south of it, life support (4) below the habitat.
const HUB = 1;
const TRUSS = 2;
const HABITAT = 3;
const LIFE_SUPPORT = 4;

/** Free play from orbit 300, Fatigue counting from orbit 260. */
function freePlay(): Station {
  const s = { ...createCampaign(1), tick: 300 * ORBIT };
  const done: Station = {
    ...s,
    campaign: {
      ...campaign(s),
      chapter: CHAPTERS.length,
      money: 500,
      fatigueSince: 260 * ORBIT,
      complete: { orbits: 300, difficulty: "standard", orbit: "LEO", seed: 1, money: 100, peakInterest: 80, contracts: 40, breakthroughs: [], favoured: [] },
    },
  };
  const r = applyCommand(done, { type: "carry-on" });
  if (!r.ok) throw new Error(r.message);
  return r.station;
}

/** The station with exercise kits in the habitat's first slots. */
function withKits(s: Station, kits: number, where = HABITAT): Station {
  return {
    ...s,
    modules: s.modules.map((m): PlacedModule => (m.id === where ? { ...m, slots: m.slots.map((x, i) => (i < kits ? "exercise-kit" : x)) } : m)),
  };
}
const running = (s: Station, ids: number[] = [HABITAT]) =>
  ({ modules: Object.fromEntries(s.modules.map((m) => [m.id, { running: { slots: m.slots.map(() => ids.includes(m.id)) } }])) }) as unknown as PowerReport;

describe("the Exercise kit (#254)", () => {
  it("is in data: one internal slot, 0.6 kW, keeping 3 crew fit, wearing like other equipment; Fatigue at 0.75×", () => {
    expect(EQUIPMENT_TYPES["exercise-kit"]).toMatchObject({ mount: "internal", draw: 0.6, exercisesCrew: 3 });
    expect(wears("exercise-kit")).toBe(true);
    expect(REPAIR_SPARES["exercise-kit"]).toBeGreaterThan(0);
    expect(EXERCISE.fatigueRate).toBe(0.75);
  });

  it("is a Free play unlock: locked in chapter 6, developed in Free play for $20M over 3 orbits, then orderable", () => {
    const ch6 = { ...createCampaign(1), campaign: { ...campaign(createCampaign(1)), chapter: 6, money: 500 } };
    expect(campaignOf(ch6)?.unlocks.find((u) => u.id === "exercise-kit")?.status).toBe("locked");
    expect(applyCommand(ch6, { type: "develop", unlock: "exercise-kit" })).toMatchObject({ ok: false, reason: "locked" });
    const s = freePlay();
    expect(campaignOf(s)?.unlocks.find((u) => u.id === "exercise-kit")).toMatchObject({ status: "available", price: 20, orbits: 3 });
    const r = applyCommand(s, { type: "develop", unlock: "exercise-kit" });
    if (!r.ok) throw new Error(r.message);
    expect(campaign(r.station).money).toBe(480);
    expect(equipmentUnlocked(r.station, "exercise-kit")).toBe(false);
    const done = advance(r.station, 3 * ORBIT);
    expect(equipmentUnlocked(done, "exercise-kit")).toBe(true);
  });

  it("slows Fatigue to 0.75× once running kits keep everyone aboard fit, and not before", () => {
    const s = freePlay();
    const crew = exerciseNow(s, running(s)).crew;
    expect(crew).toBeGreaterThan(0);
    const one = withKits(s, 1);
    expect(exerciseNow(one, running(one))).toEqual({ kits: 1, keepsFit: 3, crew });
    expect(fatigueRate(one, running(one))).toBe(crew <= 3 ? 0.75 : 1);
    // Unpowered kits keep no one fit.
    expect(fatigueRate(one, running(one, []))).toBe(1);
    const enough = withKits(s, Math.ceil(crew / 3));
    expect(fatigueRate(enough, running(enough))).toBe(0.75);
  });

  it("takes a quarter of each tick off every crew member's count while it holds, so Fatigue comes later", () => {
    const s = withKits(freePlay(), 2);
    const power = running(s);
    let t = s;
    for (let i = 0; i < 4; i++) t = stepFatigue({ ...t, tick: t.tick + 1 }, power);
    expect(campaign(t).members.every((p) => Math.abs((p.rest ?? 0) - 1) < 1e-9)).toBe(true);
    // A crew member aboard since Fatigue began is fatigued at 40 orbits counted: 40 / 0.75 orbits with kits all the way.
    const p = campaign(s).members[0] as NonNullable<Station["campaign"]>["members"][number];
    const at = (orbits: number, rest: number) => isFatigued({ ...s, tick: 260 * ORBIT + orbits * ORBIT }, { ...p, arrived: 0, rest });
    const rested = (orbits: number) => orbits * ORBIT * (1 - EXERCISE.fatigueRate);
    expect(at(FATIGUE.orbits.standard, rested(FATIGUE.orbits.standard))).toBe(false);
    expect(at(Math.ceil(FATIGUE.orbits.standard / EXERCISE.fatigueRate), rested(Math.ceil(FATIGUE.orbits.standard / EXERCISE.fatigueRate)))).toBe(true);
  });

  it("runs on the station's own power through the campaign's tick, and its rest is saved", () => {
    const s = withKits(freePlay(), 2);
    expect(fatigueRate(s, powerReport(s, false))).toBe(0.75);
    const later = advance(s, 10);
    expect((campaign(later).members[0]?.rest ?? 0)).toBeCloseTo(10 * (1 - EXERCISE.fatigueRate));
    const back = loadStation(saveStation(later));
    if (!back.ok) throw new Error(back.message);
    expect(campaign(back.station).members[0]?.rest).toBeCloseTo(campaign(later).members[0]?.rest ?? 0);
  });

  it("disturbs the lab it's in, or a lab joined to its module, with the cause “exercise”; no further, and not with no one aboard", () => {
    const s = withKits(freePlay(), 1);
    expect(labDisturbance(s, HABITAT)).toEqual({ cause: "exercise", text: "exercise in the lab" });
    expect(labDisturbance(s, HUB)).toEqual({ cause: "exercise", text: "exercise next door" });
    expect(labDisturbance(s, LIFE_SUPPORT)).toEqual({ cause: "exercise", text: "exercise next door" });
    expect(labDisturbance(s, TRUSS)).toBeNull();
    expect(labDisturbance({ ...s, modules: s.modules.map((m) => ({ ...m, crew: 0 })) }, HUB)).toBeNull();
    // An offline module's kit is still.
    expect(labDisturbance({ ...s, offline: [HABITAT] }, HUB)).toBeNull();
  });

  it("Well rested: 50 orbits in a row with no crew fatigued; a fatigued crew member resets the count", () => {
    const fresh = (s: Station): Station => ({ ...s, campaign: { ...campaign(s), members: campaign(s).members.map((p) => ({ ...p, arrived: s.tick })) } });
    const power = running(freePlay(), []);
    const start = stepAmbitions(fresh(freePlay()), power);
    expect(campaign(start).late?.heldSince?.["well-rested"]).toBe(300 * ORBIT);
    const met = (s: Station) => campaign(s).late?.met.map((m) => m.id) ?? [];
    // Fatigue at 40 orbits would break it, so the crew stays fresh only with rest: give them plenty.
    const restful = (s: Station, orbits: number): Station => ({ ...s, tick: s.tick + orbits * ORBIT, campaign: { ...campaign(s), members: campaign(s).members.map((p) => ({ ...p, rest: orbits * ORBIT })) } });
    expect(met(stepAmbitions(restful(start, 49), power))).toEqual([]);
    expect(campaignOf(restful(start, 49))?.ambitions.find((a) => a.id === "well-rested")?.progress).toBe("49 of 50 orbits with no one fatigued");
    expect(met(stepAmbitions(restful(start, 50), power))).toEqual(["well-rested"]);
    // Fatigued at 45: the count is gone.
    const tired = stepAmbitions({ ...start, tick: start.tick + 45 * ORBIT }, power);
    expect(campaign(tired).late?.heldSince?.["well-rested"]).toBeUndefined();
    expect(campaignOf(tired)?.ambitions.find((a) => a.id === "well-rested")?.progress).toMatch(/^\d+ crew fatigued$/);
  });
});
