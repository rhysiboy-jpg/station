// The Escalation (#176): once the Long run is taken on, the bloc not chosen
// grounds its launch vehicles for a while; and chapter 5's last milestone,
// public interest held at 80 for 5 orbits (85 before #204).
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  breakthroughContract,
  campaignOf,
  CHAPTERS,
  createCampaign,
  ESCALATION,
  LAUNCH_VEHICLES,
  launchWindowsAfter,
  loadStation,
  saveStation,
  TICKS_PER_ORBIT,
  vehiclePrice,
  type Command,
  type LaunchVehicleId,
  type Station,
} from "./index";
import { stepChapters } from "./chapters";
import { stepEscalation } from "./escalation";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const ORBIT = TICKS_PER_ORBIT;
const ok = (station: Station, command: Command): Station => {
  const r = applyCommand(station, command);
  if (!r.ok) throw new Error(r.message);
  return r.station;
};

/** Chapter 5 open, roles chosen, with money to spend. */
function opened(): Station {
  const c = createCampaign(1);
  const s = stepChapters({ ...c, campaign: { ...campaign(c), chapter: 4, milestonesMet: CHAPTERS[3]?.milestones.map((_, i) => i) ?? [] } });
  return { ...s, campaign: { ...campaign(s), money: 900, roles: { scientists: 1, chosen: true } } };
}

/** The Aster Accord's Long run taken on. */
function longRun(station = opened()): Station {
  const s = { ...station, campaign: { ...campaign(station), board: [{ offerId: 80, contract: breakthroughContract(1, "aster", 2) }], breakthrough: { rest: {}, delivered: [], running: { bloc: "aster" as const, step: 2 } } } };
  return ok(s, { type: "accept-contract", offerId: 80 });
}

/** The Escalation alone, run tick by tick. */
function run(station: Station, ticks: number): Station {
  let s = station;
  for (let i = 0; i < ticks; i++) s = stepEscalation({ ...s, tick: s.tick + 1 });
  return s;
}

const cargo = { equipment: {}, food: 10, water: 0 };
const order = (s: Station, vehicle: LaunchVehicleId) => applyCommand(s, { type: "order-launch", vehicle, window: launchWindowsAfter(s.tick, 1)[0] as number, manifest: cargo });

describe("the Escalation", () => {
  it("is scheduled once the Long run is taken on, 2–8 orbits later, on the bloc not chosen, lasting 4–8 orbits", () => {
    expect(campaign(opened()).escalation).toBeUndefined();
    const s = longRun();
    const e = campaign(s).escalation;
    expect(e?.bloc).toBe("talon");
    const start = ((e?.at ?? 0) - s.tick) / ORBIT;
    expect(start).toBeGreaterThanOrEqual(ESCALATION.startOrbits.min);
    expect(start).toBeLessThanOrEqual(ESCALATION.startOrbits.max);
    expect((e?.length ?? 0) / ORBIT).toBeGreaterThanOrEqual(ESCALATION.lengthOrbits.min);
    expect((e?.length ?? 0) / ORBIT).toBeLessThanOrEqual(ESCALATION.lengthOrbits.max);
    // Seeded: the same each time.
    expect(campaign(longRun()).escalation).toEqual(e);
  });

  it("grounds the bloc's vehicles, refunding launches booked on them that haven't flown; launches in flight still arrive", () => {
    let s = longRun();
    const e = campaign(s).escalation as NonNullable<ReturnType<typeof campaign>["escalation"]>;
    // Just before it: one booked on the Talon Compact's module carrier for later, one already flown.
    s = run(s, e.at - s.tick - 3 * ORBIT);
    const talon = (Object.keys(LAUNCH_VEHICLES) as LaunchVehicleId[]).find((v) => LAUNCH_VEHICLES[v].maker === "talon") as LaunchVehicleId;
    const later = launchWindowsAfter(e.at, 1)[0] as number;
    const booked = ok(s, { type: "order-launch", vehicle: talon, window: launchWindowsAfter(s.tick, 3).find((w) => w > e.at) ?? later, manifest: { equipment: {}, food: 0, water: 0, module: "lab" } });
    const flown = ok(booked, { type: "order-launch", vehicle: talon, window: launchWindowsAfter(s.tick, 1)[0] as number, manifest: { equipment: {}, food: 0, water: 0, module: "lab" } });
    const money = campaign(flown).money;
    const paidLater = campaign(flown).launches.find((l) => l.window > e.at)?.paid ?? 0;
    const on = run(flown, e.at - flown.tick);
    expect(campaign(on).escalation?.began).toBe(true);
    expect(campaign(on).launches.every((l) => l.window <= e.at)).toBe(true);
    expect(campaign(on).launches).toHaveLength(1);
    expect(campaign(on).money - money).toBeCloseTo(paidLater, 6);
    expect(campaign(on).news.map((n) => n.text).join(" ")).toMatch(/Escalation! .*Talon Compact grounds its launch vehicles.*cancelled and refunded/);
    // Ordering them is refused, saying why; the Aster Accord's still fly; commercial ones cost more.
    expect(order(on, talon)).toMatchObject({ ok: false, reason: "escalation", message: expect.stringMatching(/^The Talon Compact has grounded its launch vehicles/) });
    expect(order(on, "medium-cargo").ok).toBe(true);
    expect(vehiclePrice("light-cargo", campaign(on))).toBeCloseTo(LAUNCH_VEHICLES["light-cargo"].price * (1 + ESCALATION.neutralSurcharge), 9);
    expect(campaignOf(on)?.milestones).toBeDefined();
    // Then they fly again, at the usual prices.
    const over = run(on, e.length);
    expect(campaign(over).escalation?.through).toBe(true);
    expect(campaign(over).news.at(-1)?.text).toMatch(/launch vehicles fly again/);
    expect(order(over, talon).ok).toBe(true);
    expect(vehiclePrice("light-cargo", campaign(over))).toBe(LAUNCH_VEHICLES["light-cargo"].price);
  });

  it("comes only once, and is saved", () => {
    const s = longRun();
    const e = campaign(s).escalation;
    const again = longRun({ ...s, campaign: { ...campaign(s), contracts: [] } });
    expect(campaign(again).escalation).toEqual(e);
    const loaded = loadStation(saveStation(run(s, (e?.at ?? 0) - s.tick)));
    if (!loaded.ok) throw new Error("didn't load");
    expect(campaign(loaded.station).escalation).toMatchObject({ ...e, began: true });
  });
});

describe("chapter 5's interest milestone", () => {
  const index = CHAPTERS[4]?.milestones.findIndex((m) => m.kind === "interestHeld") ?? -1;
  const at = (s: Station, publicInterest: number): Station => ({ ...s, campaign: { ...campaign(s), publicInterest } });
  // A Breakthrough delivered (#203): the hold only counts from then on.
  const delivered = (s: Station): Station => {
    const c = campaign(s);
    return { ...s, campaign: { ...c, breakthrough: { delivered: ["aster"], rest: c.breakthrough?.rest ?? {} } } };
  };

  it("counts nothing before a Breakthrough, however high interest is (#203)", () => {
    const s = stepChapters(at(opened(), 95));
    expect(campaign(s).interestHeldSince).toBeUndefined();
    expect(campaignOf(s)?.milestones[index]?.progress).toBe("Interest is 95: it counts once a Breakthrough is delivered");
    const later = stepChapters(at({ ...s, tick: s.tick + 6 * ORBIT }, 95));
    expect(campaign(later).milestonesMet).not.toContain(index);
    // Once one is delivered, the count starts.
    const after = stepChapters(delivered(later));
    expect(campaign(after).interestHeldSince).toBe(after.tick);
  });

  it("is met once interest has stayed at 80 or more for 5 orbits in a row, showing its progress", () => {
    expect(index).toBeGreaterThanOrEqual(0);
    const s = stepChapters(at(delivered(opened()), 90));
    expect(campaign(s).interestHeldSince).toBe(s.tick);
    // Held for 3 orbits, then it dips: the count starts again.
    let t = at({ ...s, tick: s.tick + 3 * ORBIT }, 90);
    t = stepChapters(t);
    expect(campaignOf(t)?.milestones[index]?.progress).toBe("3.0 of 5 orbits at 80 or more");
    t = stepChapters(at(t, 79));
    expect(campaign(t).interestHeldSince).toBeUndefined();
    expect(campaignOf(t)?.milestones[index]?.progress).toBe("Interest is 79");
    t = stepChapters(at(t, 81));
    const from = t.tick;
    t = stepChapters(at({ ...t, tick: from + 5 * ORBIT - 1 }, 81));
    expect(campaign(t).milestonesMet).not.toContain(index);
    t = stepChapters(at({ ...t, tick: from + 5 * ORBIT }, 81));
    expect(campaign(t).milestonesMet).toContain(index);
    expect(campaignOf(t)?.milestones[index]?.progress).toBeUndefined();
  });

  it("is saved, and nothing is counted outside chapter 5", () => {
    const s = stepChapters(at(delivered(opened()), 90));
    const loaded = loadStation(saveStation(s));
    if (!loaded.ok) throw new Error("didn't load");
    expect(campaign(loaded.station).interestHeldSince).toBe(s.tick);
    const early = createCampaign(1);
    expect(campaign(advance(at(early, 95), 1)).interestHeldSince).toBeUndefined();
  });
});
