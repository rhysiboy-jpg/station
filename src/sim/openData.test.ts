// The Open-data antenna (#202): a layout answer to Disinformation. Developed
// in chapter 5, fitted on a hardpoint and powered, it stops Disinformation's
// drain on public interest. It sends no data.
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  campaignOf,
  CHAPTERS,
  createCampaign,
  EQUIPMENT_TYPES,
  powerOf,
  TICKS_PER_ORBIT,
  UNLOCKS,
  WORLD,
  type Station,
} from "./index";
import { stepChapters } from "./chapters";
import { disinformationAnswered, stepWorld } from "./world";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const TRUSS = 2;

/** Chapter 5, with the Talon Compact's Disinformation under way, and the antenna on the truss if `fitted`. */
function lied(fitted: boolean): Station {
  const c = createCampaign(1);
  const s = stepChapters({ ...c, campaign: { ...campaign(c), chapter: 4, milestonesMet: CHAPTERS[3]?.milestones.map((_, i) => i) ?? [] } });
  const k = campaign(s);
  const modules = s.modules.map((m) => (m.id === TRUSS && fitted ? { ...m, hardpoints: m.hardpoints.map((e, i) => (i === 2 ? ("open-data-antenna" as const) : e)) } : m));
  const world = { ...(k.world as NonNullable<typeof k.world>), quietUntil: Infinity, disinformation: { talon: s.tick + 8 * TICKS_PER_ORBIT } };
  return { ...s, modules, campaign: { ...k, money: 200, publicInterest: 60, world } };
}

const lostIn = (s: Station, ticks: number) => {
  let x = s;
  for (let i = 0; i < ticks; i++) x = stepWorld({ ...x, tick: x.tick + 1 });
  return campaign(s).publicInterest - campaign(x).publicInterest;
};

describe("the Open-data antenna (#202)", () => {
  it("is external equipment with no data of its own, gated by an unlock that comes in chapter 5", () => {
    const type = EQUIPMENT_TYPES["open-data-antenna"];
    expect(type.mount).toBe("external");
    expect("downlinkPerHour" in type).toBe(false);
    expect(UNLOCKS["open-data"]).toMatchObject({ chapter: 5, equipment: "open-data-antenna" });
    expect(UNLOCKS["open-data"].price).toBeGreaterThan(0);
  });

  it("while powered and online, Disinformation drains nothing; without it, about 1 interest an orbit", () => {
    expect(lostIn(lied(false), TICKS_PER_ORBIT)).toBeCloseTo(WORLD.disinformation.interestPerOrbit, 6);
    const fitted = lied(true);
    expect(disinformationAnswered(fitted, powerOf(fitted))).toBe(1);
    // By day it's powered (a station short of power sheds it in eclipse, as any comms).
    expect(lostIn(fitted, 100)).toBeCloseTo(0, 6);
  });

  it("shed or offline, it answers nothing and the drain returns", () => {
    const fitted = lied(true);
    const power = powerOf(fitted);
    const shed = { ...power, modules: { ...power.modules, [TRUSS]: { ...power.modules[TRUSS]!, running: { ...power.modules[TRUSS]!.running, hardpoints: power.modules[TRUSS]!.running.hardpoints.map(() => false) } } } };
    expect(disinformationAnswered(fitted, shed)).toBe(0);
    const offline = { ...power, modules: { ...power.modules, [TRUSS]: { ...power.modules[TRUSS]!, offline: true } } };
    expect(disinformationAnswered(fitted, offline)).toBe(0);
  });

  it("can't be ordered until its unlock is developed, and comes with chapter 5", () => {
    const order = (s: Station) => applyCommand(s, { type: "order-launch", vehicle: "light-cargo", window: campaignOf(s)?.windows[0] ?? 0, manifest: { equipment: { "open-data-antenna": 1 }, food: 0, water: 0 } });
    const s = lied(false);
    const refused = order(s);
    expect(refused).toMatchObject({ ok: false });
    expect(refused.ok ? "" : refused.message).toMatch(/isn't unlocked yet/);
    const developed = { ...s, campaign: { ...campaign(s), developed: [...campaign(s).developed, "open-data" as const] } };
    const ordered = order(developed);
    expect(ordered.ok ? "" : ordered.message).toBe("");
    // Before chapter 5 it isn't offered at all.
    expect(order({ ...developed, campaign: { ...campaign(developed), chapter: 4 } })).toMatchObject({ ok: false });
  });

  it("is named in the news when Disinformation begins", () => {
    const s = lied(false);
    const k = campaign(s);
    const world = { ...(k.world as NonNullable<typeof k.world>), quietUntil: 0, disinformation: {}, seen: { aster: 0, talon: 1 } };
    const next = stepWorld({ ...s, tick: s.tick + 1, campaign: { ...k, world } });
    expect(campaign(next).news.at(-1)?.text).toMatch(/A working open-data antenna would answer it\.$/);
  });
});
