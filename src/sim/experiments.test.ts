import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  campaignOf,
  contractById,
  createCampaign,
  dataOf,
  EXPERIMENT_PASS,
  loadStation,
  saveStation,
  SECONDS_PER_TICK,
  type Command,
  type CommandResult,
  type ContractId,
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
const TICKS_PER_HOUR = 3600 / SECONDS_PER_TICK;

/** The lab: docked north of the core node, as if it had been launched, docked and hooked up. */
const LAB = 6;

/**
 * The starting campaign with a lab holding two lab racks, both crew working
 * there, and this research contract accepted. Racks fitted directly, as if
 * crew had installed them.
 */
function withExperiment(id: ContractId = "cool-flames"): Station {
  const base = createCampaign(1);
  const lab = {
    id: LAB,
    type: "lab" as const,
    // Below the life support module, at its south port.
    position: { x: 1, y: 6 },
    rotation: 0 as const,
    slots: ["lab-rack", "lab-rack", null, null] as (EquipmentTypeId | null)[],
    hardpoints: [null, null] as (EquipmentTypeId | null)[],
    crew: 2,
  };
  const modules = [...base.modules.map((m) => (m.id === 3 ? { ...m, crew: 0 } : m)), lab];
  const offered = { ...base, modules, nextModuleId: LAB + 1, campaign: { ...campaign(base), board: [{ offerId: 99, contract: contractById(id) }] } };
  return run(offered, { type: "accept-contract", offerId: 99 });
}
const contractId = (station: Station) => report(station).contracts[0]?.id ?? 0;
const assign = (station: Station, slot: number | null): Command => ({
  type: "assign-experiment",
  contractId: contractId(station),
  rack: slot === null ? null : { moduleId: LAB, slot },
});
const experiment = (station: Station) => report(station).contracts[0]?.experiment;

describe("an experiment", () => {
  it("waits for the player to assign it to a lab rack", () => {
    const station = withExperiment();

    expect(experiment(station)).toMatchObject({ stage: "unassigned", hoursDone: 0, quality: null });
    expect(experiment(advance(station, 100))?.hoursDone).toBe(0);
  });

  it("is refused on something that isn't a lab rack, or a rack already busy with another", () => {
    const station = withExperiment();

    expect(applyCommand(station, { type: "assign-experiment", contractId: contractId(station), rack: { moduleId: LAB, slot: 2 } })).toMatchObject({
      ok: false,
      reason: "not-a-rack",
    });
  });

  it("runs only in a lab: a lab rack fitted anywhere else won't do", () => {
    const station = withExperiment();
    const habitatRack = { ...station, modules: station.modules.map((m) => (m.id === 3 ? { ...m, slots: ["lab-rack", null, null, null] as (EquipmentTypeId | null)[] } : m)) };

    expect(applyCommand(habitatRack, { type: "assign-experiment", contractId: contractId(station), rack: { moduleId: 3, slot: 0 } })).toMatchObject({
      ok: false,
      reason: "not-in-lab",
    });
  });

  it("runs while its rack is powered and tended, at full quality while the lab stays in its band", () => {
    const station = advance(run(withExperiment(), assign(withExperiment(), 0)), 200);

    expect(experiment(station)).toMatchObject({ stage: "running", quality: 1 });
    expect(experiment(station)?.hoursDone).toBeCloseTo(200 / TICKS_PER_HOUR, 6);
  });

  it("loses quality for every tick the lab is outside its temperature band", () => {
    const station = run(withExperiment(), assign(withExperiment(), 0));
    // Hot for 50 ticks (heat takes a while to come back down, so check the share directly after).
    const hot = advance({ ...station, temperature: { ...station.temperature, [LAB]: 30 } }, 50);

    expect(experiment(hot)?.quality).toBeLessThan(1);
    expect(experiment(hot)?.conditions.temperature.met).toBe(false);
  });

  it("loses quality while its rack isn't tended, and makes no progress", () => {
    const station = run(withExperiment(), assign(withExperiment(), 0));
    // Both crew move out of the lab into the core node.
    const away = run(station, { type: "move-crew", from: LAB, to: 1 }, { type: "move-crew", from: LAB, to: 1 });
    const later = advance(away, 100);

    expect(experiment(later)?.hoursDone).toBe(0);
    expect(experiment(later)?.quality).toBe(0);
    expect(experiment(later)?.conditions.tended).toBe(false);
  });

  it("can be paused or moved to another rack without losing progress", () => {
    const station = advance(run(withExperiment(), assign(withExperiment(), 0)), 100);
    const paused = advance(run(station, assign(station, null)), 50);
    const moved = advance(run(paused, assign(paused, 1)), 50);

    expect(experiment(paused)?.hoursDone).toBeCloseTo(100 / TICKS_PER_HOUR, 6);
    expect(experiment(moved)?.hoursDone).toBeCloseTo(150 / TICKS_PER_HOUR, 6);
    expect(experiment(moved)?.rack).toEqual({ moduleId: LAB, slot: 1 });
  });

  it("is saved, progress and all", () => {
    const station = advance(run(withExperiment(), assign(withExperiment(), 0)), 123);
    const loaded = loadStation(saveStation(station));

    expect(loaded.ok && loaded.station).toEqual({ ...station, history: [] });
  });
});

describe("a finished experiment", () => {
  /** The experiment's run as if it had just reached its rack-hours, at this quality. */
  function finishing(quality: number): Station {
    const station = run(withExperiment(), assign(withExperiment(), 0));
    const c = campaign(station);
    const k = c.contracts[0] as (typeof c.contracts)[number];
    const needed = Math.ceil(contractById("cool-flames").experiment?.rackHours ?? 0) * TICKS_PER_HOUR;
    const runTicks = Math.round(needed / quality);
    const e = { ...(k.experiment as NonNullable<typeof k.experiment>), progressTicks: needed - 1, runTicks, goodTicks: Math.round(runTicks * quality) - 1 };
    return { ...station, campaign: { ...c, contracts: [{ ...k, experiment: e }] } };
  }

  it("passes at 60% quality or better, then waits for its data to reach Earth", () => {
    const done = advance(finishing(0.8), 1);

    expect(EXPERIMENT_PASS).toBe(0.6);
    expect(experiment(done)?.stage).toBe("sending");
    expect(report(done).contracts).toHaveLength(1);
  });

  it("is delivered once its data has been sent, paying more for higher quality", () => {
    const pay = (quality: number) => {
      const done = advance(finishing(quality), 1);
      const before = report(done).publicInterest;
      // Its results all sent, as if by an antenna (#220).
      const c = campaign(done);
      const k = c.contracts[0] as (typeof c.contracts)[number];
      const e = k.experiment as NonNullable<typeof k.experiment>;
      const allSent = { ...done, campaign: { ...c, contracts: [{ ...k, experiment: { ...e, sending: { lab: LAB, sent: 3 } } }] } };
      const sent = advance(allSent, 1);
      expect(report(sent).contracts).toEqual([]);
      expect(report(sent).completed).toEqual([{ id: "cool-flames", kind: "research" }]);
      return report(sent).publicInterest - before;
    };

    expect(pay(1)).toBeGreaterThan(pay(0.7));
  });

  describe("its own results (#220)", () => {
    const tickHours = SECONDS_PER_TICK / 3600;
    /** Passed, with the racks stopped (no crew in the lab) and the data storage full of ordinary data. */
    const passed = (copies = 1): Station => {
      const done = advance(finishing(0.8), 1);
      const c = campaign(done);
      const k = c.contracts[0] as (typeof c.contracts)[number];
      const contracts = Array.from({ length: copies }, (_, i) => ({ ...k, id: k.id + i * 1000 }));
      // An antenna and full data storage on the lab, as if fitted.
      const modules = done.modules.map((m) =>
        m.id === LAB ? { ...m, crew: 0, slots: ["lab-rack", "lab-rack", "data-storage", null] as (EquipmentTypeId | null)[], hardpoints: ["antenna", null] as (EquipmentTypeId | null)[] } : m,
      );
      return { ...done, data: { [`${LAB}:2`]: 1e6 }, modules, campaign: { ...c, contracts } };
    };
    const ticksFor = (s: Station, gb: number) => Math.min(5000, Math.ceil(gb / (dataOf(s).downlink * tickHours)));

    it("are sent ahead of stored data, with the racks stopped, and then it's delivered", () => {
      const s = passed();
      expect(dataOf(s).downlink).toBeGreaterThan(0);
      expect(dataOf(s).produced).toBe(0);
      const stored = dataOf(s).stored;
      const after = advance(s, ticksFor(s, 3) + 1);
      expect(report(after).contracts).toEqual([]);
      expect(report(after).completed).toEqual([{ id: "cool-flames", kind: "research" }]);
      // The stored data waited behind the results.
      expect(dataOf(after).stored).toBeGreaterThan(stored - dataOf(s).downlink * tickHours * 3);
    });

    it("are each experiment's own: two passed experiments need twice the data", () => {
      const s = passed(2);
      const once = advance(s, ticksFor(s, 3) + 1);
      expect(report(once).contracts).toHaveLength(1);
      // Longer for the second: the antenna can be shed in eclipse.
      const twice = advance(once, ticksFor(s, 3) * 3);
      expect(report(twice).contracts).toHaveLength(0);
    });
  });

  it("fails below the pass mark, costing public interest, with news", () => {
    const done = advance(finishing(0.4), 1);

    expect(report(done).contracts).toEqual([]);
    expect(report(done).publicInterest).toBeLessThan(report(finishing(0.4)).publicInterest);
    expect(report(done).news.at(-1)?.text).toMatch(/quality/i);
  });
});
