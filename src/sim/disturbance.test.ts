// Disturbance (#146): docking, unloading, undocking and spacewalks at or next
// to a lab, and a crowded lab, each spoil an experiment's ticks.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  campaignOf,
  capabilityOf,
  CARGO_SHIP,
  contractById,
  CONTRACT_TEMPLATES,
  createCampaign,
  DOCKING_TICKS,
  dockingSpots,
  FLAGSHIP_EXPERIMENT,
  generateContract,
  hatchesOf,
  labDisturbance,
  nextRandom,
  SECONDS_PER_TICK,
  sponsorsFor,
  type Command,
  type CommandResult,
  type Contract,
  type EquipmentTypeId,
  type Station,
} from "./index";

const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}: ${result.message}`);
  return result.station;
};
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => ok(applyCommand(s, c)), station);
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;

// The starting station: docking hub (1), truss (2) north, habitat (3) south of the hub, life support (4)
// below the habitat, and the escape vehicle (5) at the hub's west port. The east port is free.
const HUB = 1;
const HABITAT = 3;
const LIFE_SUPPORT = 4;

/** The starting campaign with a cargo ship docking at the hub's east port. */
function shipDocking(): Station {
  const base = createCampaign(1);
  const waiting = { ...base, campaign: { ...campaign(base), arrivals: [{ id: 1, module: "cargo-ship" as const, cargo: { food: 0, water: 0, equipment: { battery: 1 } } }], nextArrivalId: 2 } };
  const spot = dockingSpots(waiting, 1)[0];
  if (!spot) throw new Error("no free docking port");
  return run(waiting, { type: "dock", arrivalId: 1, position: spot.position, rotation: spot.rotation });
}

describe("a lab is disturbed", () => {
  it("by a spacecraft docking at it, or at a module joined to it, and not further away", () => {
    const docking = shipDocking();
    expect(labDisturbance(docking, HUB)).toEqual({ cause: "docking", text: "cargo ship docking at the lab" });
    expect(labDisturbance(docking, HABITAT)).toEqual({ cause: "docking", text: "cargo ship docking next door" });
    expect(labDisturbance(docking, LIFE_SUPPORT)).toBeNull();
  });

  it("by a cargo ship unloading, then waiting to undock, next door; not once it has gone", () => {
    const docked = advance(shipDocking(), DOCKING_TICKS);
    expect(labDisturbance(docked, HABITAT)).toEqual({ cause: "unloading", text: "cargo ship unloading next door" });

    const job = campaignOf(docked)?.jobs[0];
    const unloaded = advance(docked, job?.duration ?? 0);
    expect(labDisturbance(unloaded, HABITAT)).toEqual({ cause: "undocking", text: "cargo ship getting ready to undock next door" });

    const gone = advance(unloaded, CARGO_SHIP.leaveTicks);
    expect(labDisturbance(gone, HABITAT)).toBeNull();
  });

  it("not by a spacecraft just sitting docked", () => {
    // The escape vehicle at the hub's west port.
    expect(labDisturbance(createCampaign(1), HABITAT)).toBeNull();
  });

  it("by a spacewalk going out from it, or from a module joined to it", () => {
    // Removing the truss's radiator: a spacewalk out of the hub's airlock.
    const walking = run(createCampaign(1), { type: "queue-removal", moduleId: 2, mount: { kind: "hardpoint", index: 3 } });
    expect(campaignOf(walking)?.jobs[0]).toMatchObject({ spacewalk: true, state: "working" });
    expect(labDisturbance(walking, HUB)).toEqual({ cause: "spacewalk", text: "a spacewalk going out from the lab" });
    expect(labDisturbance(walking, HABITAT)).toEqual({ cause: "spacewalk", text: "a spacewalk going out next door" });
    expect(labDisturbance(walking, LIFE_SUPPORT)).toBeNull();
  });

  it("not by an unload no crew are working on (#220)", () => {
    const docked = advance(shipDocking(), DOCKING_TICKS);
    // Nobody aboard to unload it: the job waits.
    const idle = { ...docked, modules: docked.modules.map((m) => ({ ...m, crew: 0 })) };
    expect(campaignOf(idle)?.jobs[0]).toMatchObject({ kind: "unload", state: "waiting" });
    expect(labDisturbance(idle, HABITAT)).toBeNull();
  });

  it("by a spacewalk from the airlock the crew use, not the nearest one (#220)", () => {
    // A second airlock below life support; the hub's airlock is nearer the truss, but the hub is shut off
    // and empty, so the crew go out from the new one.
    const base = createCampaign(1);
    const airlock = { id: 9, type: "airlock" as const, position: { x: 0, y: 6 }, rotation: 0 as const, slots: [], hardpoints: [], crew: 0 };
    const withAirlock = { ...base, modules: [...base.modules, airlock], nextModuleId: 10 };
    const hatch = hatchesOf(withAirlock).find(({ connection: { a, b } }) => [a.moduleId, b.moduleId].includes(HUB) && [a.moduleId, b.moduleId].includes(HABITAT))?.key as string;
    const shut = { ...withAirlock, closedHatches: [hatch] };
    const walking = run(shut, { type: "queue-removal", moduleId: 2, mount: { kind: "hardpoint", index: 3 } });
    expect(campaignOf(walking)?.jobs[0]).toMatchObject({ spacewalk: true, state: "working" });
    expect(labDisturbance(walking, LIFE_SUPPORT)).toEqual({ cause: "spacewalk", text: "a spacewalk going out next door" });
    expect(labDisturbance(walking, HUB)).toBeNull();
  });

  it("by a crowded lab: its crew room full", () => {
    const base = createCampaign(1);
    const full = { ...base, modules: base.modules.map((m) => (m.id === HABITAT ? { ...m, crew: 6 } : m)) };
    expect(labDisturbance(full, HABITAT)).toEqual({ cause: "crowded", text: "the lab is crowded: 6 of 6 crew" });
    expect(labDisturbance(base, HABITAT)).toBeNull();
  });
});

/** The lab: below the life support module, with two lab racks. */
const LAB = 6;
function withExperiment(contract: Contract, labCrew: number): Station {
  const base = createCampaign(1);
  const lab = {
    id: LAB,
    type: "lab" as const,
    position: { x: 0, y: 6 },
    rotation: 0 as const,
    slots: ["lab-rack", "lab-rack", null, null] as (EquipmentTypeId | null)[],
    hardpoints: [null, null] as (EquipmentTypeId | null)[],
    crew: labCrew,
  };
  const modules = [...base.modules.map((m) => (m.id === HABITAT ? { ...m, crew: 4 - labCrew } : m)), lab];
  const offered = { ...base, modules, nextModuleId: LAB + 1, campaign: { ...campaign(base), board: [{ offerId: 9, contract }] } };
  const accepted = run(offered, { type: "accept-contract", offerId: 9 });
  const id = campaignOf(accepted)?.contracts[0]?.id ?? 0;
  return run(accepted, { type: "assign-experiment", contractId: id, rack: { moduleId: LAB, slot: 0 } });
}
const experiment = (station: Station) => campaignOf(station)?.contracts[0]?.experiment;

describe("a disturbed experiment", () => {
  it("counts each disturbed tick as a bad one, and its card names the cause", () => {
    const crowded = advance(withExperiment(contractById("cool-flames"), 4), 100);
    expect(experiment(crowded)?.conditions.disturbed).toEqual({ cause: "crowded", text: "the lab is crowded: 4 of 4 crew" });
    expect(experiment(crowded)?.quality).toBe(0);
    expect(experiment(crowded)?.hoursDone).toBeGreaterThan(0);

    const calm = advance(withExperiment(contractById("cool-flames"), 2), 100);
    expect(experiment(calm)?.conditions.disturbed).toBeNull();
    expect(experiment(calm)?.quality).toBe(1);
  });
});

describe("a pass mark of its own", () => {
  /** A short experiment, crowded for its first 10 ticks, then calm: just under 100% quality. */
  const nearlyPerfect = (pass?: number) => {
    const k: Contract = { ...contractById("cool-flames"), experiment: { rackHours: 1, minC: 18, maxC: 24, dataGB: 0, ...(pass === undefined ? {} : { pass }) } };
    const start = advance(withExperiment(k, 4), 10);
    const calm = { ...start, modules: start.modules.map((m) => (m.id === LAB ? { ...m, crew: 2 } : m.id === HABITAT ? { ...m, crew: 2 } : m)) };
    return advance(calm, 3600 / SECONDS_PER_TICK + 20);
  };

  it("fails an experiment below it, where the usual 60% passes", () => {
    expect(campaign(nearlyPerfect()).outcomes.at(-1)).toMatchObject({ met: true });
    const strict = campaign(nearlyPerfect(1)).outcomes.at(-1);
    expect(strict).toMatchObject({ met: false });
    expect(strict?.reason).toMatch(/below the 100% it needed/);
  });
});

describe("Flagship research", () => {
  const stream = (seed: number) => {
    let state = seed;
    return () => {
      const r = nextRandom(state);
      state = r.state;
      return r.value;
    };
  };
  const research = CONTRACT_TEMPLATES.filter((t) => t.work === "experiment");
  const made = (tier: "local" | "national" | "flagship") => {
    const cast = sponsorsFor(1).filter((s) => s.tier === tier);
    const cap = { ...capabilityOf(createCampaign(1)), lab: true, publicInterest: 100 };
    return research.flatMap((t) => Array.from({ length: 20 }, (_, i) => generateContract(t, cap, cast, stream(i + 1), i)));
  };

  it("asks for a 2 °C band and a 70% pass mark, and pays more", () => {
    for (const k of made("flagship")) {
      expect(k.experiment && k.experiment.maxC - k.experiment.minC).toBe(FLAGSHIP_EXPERIMENT.bandWidth);
      expect(k.experiment?.pass).toBe(0.7);
    }
    const pay = (ks: Contract[]) => ks.reduce((n, k) => n + k.reward.publicInterest + k.reward.money, 0);
    expect(pay(made("flagship"))).toBeGreaterThan(pay(made("local")) * 2);
  });

  it("is the only research with them: the rest keep their bands and the usual pass mark", () => {
    for (const k of [...made("local"), ...made("national")]) {
      expect(k.experiment?.pass).toBeUndefined();
      expect((k.experiment?.maxC ?? 0) - (k.experiment?.minC ?? 0)).toBeGreaterThanOrEqual(2);
    }
  });
});
