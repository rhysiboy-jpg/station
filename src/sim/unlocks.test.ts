import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  campaignOf,
  createCampaign,
  createStation,
  LAUNCH_WINDOW_ORBITS,
  loadStation,
  MODULE_TYPES,
  saveStation,
  spacewalkTicks,
  TICKS_PER_ORBIT,
  UNLOCKS,
  type Command,
  type CommandResult,
  type EquipmentTypeId,
  type Station,
  type UnlockId,
} from "./index";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);
const report = (station: Station) => {
  const c = campaignOf(station);
  if (!c) throw new Error("not a campaign");
  return c;
};
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const statusOf = (station: Station, id: UnlockId) => report(station).unlocks.find((u) => u.id === id)?.status;
const develop = (unlock: UnlockId): Command => ({ type: "develop", unlock });
/** The starting campaign, with money to spare, in a given chapter. */
const inChapter = (chapter: number, money = 500): Station => {
  const station = createCampaign(1);
  return { ...station, campaign: { ...campaign(station), chapter, money } };
};
const WINDOW = LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT;
const orderModule = (module: "airlock" | "lab", window = WINDOW): Command => ({
  type: "order-launch",
  vehicle: "module-carrier",
  window,
  manifest: { equipment: {}, food: 0, water: 0, module },
});

describe("unlocks", () => {
  it("start locked or available by what makes them available", () => {
    const station = inChapter(1);

    expect(statusOf(station, "airlock-module")).toBe("available");
    expect(statusOf(station, "robotic-arm")).toBe("locked");
    expect(statusOf(station, "lab")).toBe("locked");
    expect(statusOf(inChapter(2), "robotic-arm")).toBe("available");
  });

  it("with nothing to develop, are ready as soon as they're available", () => {
    expect(statusOf(inChapter(2), "lab")).toBe("developed");
  });

  it("are developed for money over some orbits, with news when ready", () => {
    const unlock = UNLOCKS["airlock-module"];
    const started = run(inChapter(1), develop("airlock-module"));

    expect(report(started).money).toBeCloseTo(500 - unlock.price, 6);
    expect(statusOf(started, "airlock-module")).toBe("developing");
    const ready = advance(started, unlock.orbits * TICKS_PER_ORBIT);
    expect(statusOf(ready, "airlock-module")).toBe("developed");
    expect(report(ready).news.some((n) => /airlock module/i.test(n.text) && /ready/i.test(n.text))).toBe(true);
  });

  it("can't be developed while locked, twice, in debt, or without the money", () => {
    expect(applyCommand(inChapter(1), develop("robotic-arm"))).toMatchObject({ ok: false, reason: "locked" });
    expect(applyCommand(run(inChapter(1), develop("airlock-module")), develop("airlock-module"))).toMatchObject({ ok: false, reason: "already-developing" });
    expect(applyCommand(inChapter(1, -5), develop("airlock-module"))).toMatchObject({ ok: false, reason: "in-debt" });
    expect(applyCommand(inChapter(1, 1), develop("airlock-module"))).toMatchObject({ ok: false, reason: "no-money" });
    expect(applyCommand(createStation(), develop("airlock-module"))).toMatchObject({ ok: false, reason: "sandbox" });
  });

  it("gate ordering: a module not yet unlocked can't be ordered", () => {
    expect(applyCommand(inChapter(1), orderModule("airlock"))).toMatchObject({ ok: false, reason: "not-unlocked" });
    expect(applyCommand(inChapter(1), orderModule("lab"))).toMatchObject({ ok: false, reason: "not-unlocked" });
    expect(applyCommand(inChapter(2), orderModule("lab")).ok).toBe(true);
    const developed = advance(run(inChapter(1), develop("airlock-module")), UNLOCKS["airlock-module"].orbits * TICKS_PER_ORBIT);
    // Development finishes as window 1 opens, so it goes on the next.
    expect(applyCommand(developed, orderModule("airlock", report(developed).windows[0])).ok).toBe(true);
  });

  it("are saved", () => {
    const station = advance(run(inChapter(1), develop("airlock-module")), 100);
    const loaded = loadStation(saveStation(station));

    expect(loaded.ok && loaded.station).toEqual({ ...station, history: [] });
  });
});

describe("the airlock module", () => {
  it("is an airlock: spacewalks start from it", () => {
    expect(MODULE_TYPES.airlock.airlock).toBe(true);
    expect(MODULE_TYPES.airlock.pressurised).toBe(true);
  });

  it("shortens spacewalks to hardpoints near it", () => {
    // An airlock docked beside the life support module (4), far from the core node.
    const base = createCampaign(1);
    const withAirlock = {
      ...base,
      modules: [...base.modules, { id: 9, type: "airlock" as const, position: { x: 1, y: 6 }, rotation: 0 as const, slots: [], hardpoints: [], crew: 0 }],
      nextModuleId: 10,
    };

    expect(spacewalkTicks(withAirlock, 4, 0) ?? Infinity).toBeLessThan(spacewalkTicks(base, 4, 0) ?? 0);
  });
});

describe("the robotic arm", () => {
  /** Chapter 2, the arm developed, an antenna in the hold. */
  const armed = (): Station => {
    const station = inChapter(2);
    const c = campaign(station);
    return { ...station, campaign: { ...c, developed: ["robotic-arm"], cargo: { ...c.cargo, equipment: { antenna: 2 } } } };
  };
  const byArm = (index: number): Command => ({
    type: "queue-install",
    moduleId: 3,
    mount: { kind: "hardpoint", index },
    equipment: "antenna" as EquipmentTypeId,
    method: "arm",
  });

  it("fits external equipment with no crew, more slowly than a spacewalk", () => {
    const station = run(armed(), byArm(0));
    const job = report(station).jobs[0];

    expect(job).toMatchObject({ method: "arm", spacewalk: false, state: "working", workersFrom: [] });
    expect(report(station).crewOnJobs).toEqual({});
    expect(job?.duration ?? 0).toBeGreaterThan(spacewalkTicks(station, 3, 0) ?? Infinity);
    const done = advance(station, job?.duration ?? 0);
    expect(done.modules.find((m) => m.id === 3)?.hardpoints[0]).toBe("antenna");
  });

  it("works one job at a time", () => {
    const station = run(armed(), byArm(0), byArm(1));

    expect(report(station).jobs.map((j) => j.state)).toEqual(["working", "waiting"]);
  });

  it("can't be used until it's developed", () => {
    const station = { ...armed(), campaign: { ...campaign(armed()), developed: [] } };

    expect(applyCommand(station, byArm(0))).toMatchObject({ ok: false, reason: "no-arm" });
  });
});
