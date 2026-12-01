import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  campaignOf,
  createCampaign,
  dataOf,
  DOCKING_TICKS,
  MODULE_TYPES,
  SPACEWALK,
  spacewalkTicks,
  type Command,
  type CommandResult,
  type EquipmentTypeId,
  type Station,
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
const stocked = (equipment: Partial<Record<EquipmentTypeId, number>>): Station => {
  const station = createCampaign(1);
  return { ...station, campaign: { ...campaign(station), cargo: { ...campaign(station).cargo, equipment } } };
};
const outside = (moduleId: number, index: number, equipment: EquipmentTypeId): Command => ({
  type: "queue-install",
  moduleId,
  mount: { kind: "hardpoint", index },
  equipment,
});

// The starting station: docking hub (1, the airlock), truss (2) north with panels on hardpoints 0 and 1
// and a radiator on 3; habitat (3); life support module (4) with a radiator on hardpoint 1.

describe("the airlock", () => {
  it("is the docking hub, from the start, as the core node is", () => {
    expect(MODULE_TYPES["docking-hub"].airlock).toBe(true);
    expect(MODULE_TYPES["core-node"].airlock).toBe(true);
  });
});

describe("a spacewalk", () => {
  it("fits external equipment from the hold onto a free hardpoint", () => {
    const queued = run(stocked({ antenna: 1 }), outside(3, 0, "antenna"));
    const ticks = report(queued).jobs[0]?.duration ?? 0;

    expect(report(queued).jobs[0]).toMatchObject({ spacewalk: true, state: "working" });
    expect(advance(queued, ticks - 1).modules.find((m) => m.id === 3)?.hardpoints[0]).toBeNull();
    expect(advance(queued, ticks).modules.find((m) => m.id === 3)?.hardpoints[0]).toBe("antenna");
  });

  it("takes two crew", () => {
    const queued = run(stocked({ antenna: 1 }), outside(3, 0, "antenna"));

    expect(SPACEWALK.crew).toBe(2);
    expect(Object.values(report(queued).crewOnJobs).reduce((a, b) => a + b, 0)).toBe(2);
  });

  it("waits while fewer than two crew are free", () => {
    const queued = run(stocked({ antenna: 1, "data-storage": 1 }), { type: "queue-install", moduleId: 3, mount: { kind: "slot", index: 0 }, equipment: "data-storage" }, outside(3, 0, "antenna"));

    expect(report(queued).jobs.map((j) => j.state)).toEqual(["working", "waiting"]);
  });

  it("takes longer the further the hardpoint is from the airlock, starting at about a third of an orbit", () => {
    const near = spacewalkTicks(createCampaign(1), 2, 2);
    const far = spacewalkTicks(createCampaign(1), 4, 0);

    expect(SPACEWALK.baseTicks).toBeCloseTo(1200 / 3, -1);
    expect(near).not.toBeNull();
    expect(far ?? 0).toBeGreaterThan(near ?? Infinity);
  });

  it("is refused onto a blocked or taken hardpoint, or one with equipment already", () => {
    // Two core nodes off the truss's east port, the lower one in front of the truss's hardpoint 2.
    const base = stocked({ radiator: 2 });
    const two = { ...base, campaign: { ...campaign(base), arrivals: [{ id: 1, module: "core-node" as const }, { id: 2, module: "core-node" as const }], nextArrivalId: 3 } };
    const first = advance(run(two, { type: "dock", arrivalId: 1, position: { x: 1, y: -2 }, rotation: 0 }), DOCKING_TICKS);
    const station = advance(run(first, { type: "dock", arrivalId: 2, position: { x: 1, y: -1 }, rotation: 0 }), DOCKING_TICKS);

    expect(applyCommand(station, outside(2, 0, "radiator"))).toMatchObject({ ok: false, reason: "slot-full" });
    expect(applyCommand(station, outside(2, 2, "radiator"))).toMatchObject({ ok: false, reason: "blocked" });
  });

  it("is refused for internal equipment", () => {
    expect(applyCommand(stocked({ battery: 1 }), outside(3, 0, "battery"))).toMatchObject({ ok: false, reason: "wrong-mount" });
  });

  it("removes external equipment back to the hold", () => {
    const queued = run(createCampaign(1), { type: "queue-removal", moduleId: 2, mount: { kind: "hardpoint", index: 3 } });
    const done = advance(queued, report(queued).jobs[0]?.duration ?? 0);

    expect(done.modules.find((m) => m.id === 2)?.hardpoints[3]).toBeNull();
    expect(report(done).cargo.equipment.radiator).toBe(1);
  });

  it("pauses while the airlock is offline", () => {
    const station = { ...run(stocked({ antenna: 1 }), outside(3, 0, "antenna")), offline: [1] };

    expect(report(station).jobs[0]?.state).toBe("paused");
  });

  it("takes its crew off tending racks", () => {
    const base = stocked({ antenna: 1 });
    const habitat = base.modules.map((m) => (m.id === 3 ? { ...m, slots: ["lab-rack", null, null, null] as (EquipmentTypeId | null)[] } : m));
    const racks = { ...base, modules: habitat };

    expect(dataOf(racks).modules[3]?.racksUntended).toBe(0);
    expect(dataOf(run(racks, outside(3, 0, "antenna"))).modules[3]?.racksUntended).toBe(1);
  });
});
