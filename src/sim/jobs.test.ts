import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  campaignOf,
  createCampaign,
  createStation,
  dataOf,
  JOB_TICKS,
  loadStation,
  saveStation,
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
/** The starting campaign with equipment already in the hold, as if a launch had arrived. */
const stocked = (equipment: Partial<Record<EquipmentTypeId, number>>): Station => {
  const station = createCampaign(1);
  return { ...station, campaign: { ...campaign(station), cargo: { ...campaign(station).cargo, equipment } } };
};
const install = (moduleId: number, index: number, equipment: EquipmentTypeId): Command => ({
  type: "queue-install",
  moduleId,
  mount: { kind: "slot", index },
  equipment,
});
const removal = (moduleId: number, index: number): Command => ({ type: "queue-removal", moduleId, mount: { kind: "slot", index } });
const slotsOf = (station: Station, id: number) => station.modules.find((m) => m.id === id)?.slots;

// The starting station: core node (1, battery in slot 0), truss (2), habitat (3, 2 crew, 4 slots),
// life support module (4, O2 unit and recycler in slots 0 and 1).

describe("an install", () => {
  it("takes equipment from the hold and fits it once crew have worked on it long enough", () => {
    const queued = run(stocked({ "data-storage": 1 }), install(3, 0, "data-storage"));

    expect(report(queued).cargo.equipment["data-storage"] ?? 0).toBe(0);
    expect(report(queued).jobs).toEqual([expect.objectContaining({ kind: "install", moduleId: 3, equipment: "data-storage", progress: 0 })]);
    expect(slotsOf(advance(queued, JOB_TICKS.install - 1), 3)?.[0]).toBeNull();
    const done = advance(queued, JOB_TICKS.install);
    expect(slotsOf(done, 3)?.[0]).toBe("data-storage");
    expect(report(done).jobs).toEqual([]);
  });

  it("is refused without the equipment in the hold, into a full slot, or into a slot already waiting for something", () => {
    const station = stocked({ battery: 2 });

    expect(applyCommand(station, install(3, 0, "lab-rack"))).toMatchObject({ ok: false, reason: "not-in-hold" });
    expect(applyCommand(station, install(1, 0, "battery"))).toMatchObject({ ok: false, reason: "slot-full" });
    const once = run(station, install(3, 0, "battery"));
    expect(applyCommand(once, install(3, 0, "battery"))).toMatchObject({ ok: false, reason: "slot-taken" });
  });

  it("is for internal equipment: external equipment needs a spacewalk", () => {
    expect(applyCommand(stocked({ radiator: 1 }), install(3, 0, "radiator"))).toMatchObject({ ok: false, reason: "wrong-mount" });
    expect(
      applyCommand(stocked({ radiator: 1 }), { type: "queue-install", moduleId: 3, mount: { kind: "hardpoint", index: 0 }, equipment: "radiator" }),
    ).toMatchObject({ ok: false, reason: "needs-spacewalk" });
  });

  it("is only in the campaign", () => {
    expect(applyCommand(createStation(), install(1, 0, "battery"))).toMatchObject({ ok: false, reason: "sandbox" });
  });
});

describe("a removal", () => {
  it("takes equipment out and returns it to the hold", () => {
    const done = advance(run(createCampaign(1), removal(1, 0)), JOB_TICKS.removal);

    expect(slotsOf(done, 1)?.[0]).toBeNull();
    expect(report(done).cargo.equipment.battery).toBe(1);
  });

  it("is refused from an empty slot", () => {
    expect(applyCommand(createCampaign(1), removal(3, 0))).toMatchObject({ ok: false, reason: "slot-empty" });
  });
});

describe("the job queue", () => {
  const three = () => run(stocked({ "data-storage": 3 }), install(3, 0, "data-storage"), install(3, 1, "data-storage"), install(3, 2, "data-storage"));

  it("is worked in order, one job per crew member", () => {
    const station = advance(three(), 10);

    expect(report(station).jobs.map((j) => [j.progress, j.state])).toEqual([
      [10, "working"],
      [10, "working"],
      [0, "waiting"],
    ]);
  });

  it("can be reordered", () => {
    const station = three();
    const last = report(station).jobs[2]?.id ?? 0;
    const moved = run(station, { type: "move-job", jobId: last, to: 0 });

    expect(report(moved).jobs.map((j) => j.id)).toEqual([last, ...report(station).jobs.slice(0, 2).map((j) => j.id)]);
  });

  it("can be cancelled, returning what it reserved to the hold", () => {
    const station = three();
    const first = report(station).jobs[0]?.id ?? 0;
    const cancelled = run(station, { type: "cancel-job", jobId: first });

    expect(report(cancelled).jobs).toHaveLength(2);
    expect(report(cancelled).cargo.equipment["data-storage"]).toBe(1);
  });

  it("pauses while its module is offline, and resumes after", () => {
    // Marked offline with nothing wrong, it recovers on the next tick.
    const station = { ...run(stocked({ "lab-rack": 1 }), install(4, 2, "lab-rack")), offline: [4] };

    expect(report(station).jobs[0]).toMatchObject({ state: "paused", progress: 0 });
    expect(report(advance(station, 1)).jobs[0]).toMatchObject({ state: "working", progress: 0 });
    expect(report(advance(station, 6)).jobs[0]?.progress).toBe(5);
  });

  it("is saved", () => {
    const station = advance(three(), 7);
    const loaded = loadStation(saveStation(station));

    expect(loaded.ok && loaded.station).toEqual({ ...station, history: [] });
  });
});

describe("who takes a job", () => {
  it("is whoever can reach it first: the nearest crew member through the air network", () => {
    // One crew member in the core node (two connections from the life support module, 4) and one in the
    // habitat (3, next to it). The habitat's is nearer, though the core node has as many crew and a lower id.
    const station = run(stocked({ "lab-rack": 1 }), { type: "move-crew", from: 3, to: 1 }, install(4, 2, "lab-rack"));

    expect(report(station).jobs[0]?.workerFrom).toBe(3);
  });
});

describe("crew on a job", () => {
  it("don't tend lab racks meanwhile", () => {
    // Two racks in the habitat, tended by its 2 crew (2 racks each), until both crew are on jobs.
    const base = createCampaign(1);
    const habitat = base.modules.map((m) => (m.id === 3 ? { ...m, slots: ["lab-rack", "lab-rack", null, null] as (EquipmentTypeId | null)[] } : m));
    const racks = { ...base, modules: habitat, campaign: { ...campaign(base), cargo: { ...campaign(base).cargo, equipment: { "data-storage": 2 } } } };

    expect(dataOf(racks).modules[3]?.racksUntended).toBe(0);
    const busy = run(racks, install(3, 2, "data-storage"), install(3, 3, "data-storage"));
    expect(dataOf(busy).modules[3]?.racksUntended).toBe(2);
    expect(report(busy).crewOnJobs).toEqual({ 3: 2 });
  });
});
