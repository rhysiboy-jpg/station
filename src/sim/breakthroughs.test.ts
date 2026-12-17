// Breakthrough programmes and the Long run (#174): each bloc's Flagship
// sponsor offers a programme of three experiments with rising demands; one runs
// at a time; delivering the Long run is a Breakthrough.
import { moveInterest } from "./interest";
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  BLOC_IDS,
  blocFlagship,
  blocOf,
  BREAKTHROUGH,
  breakthroughContract,
  CHAPTERS,
  createCampaign,
  loadStation,
  MODULE_TYPES,
  saveStation,
  SECONDS_PER_TICK,
  TICKS_PER_ORBIT,
  type BlocId,
  type Command,
  type CommandResult,
  type EquipmentTypeId,
  type PlacedModule,
  type Station,
} from "./index";
import { stepChapters } from "./chapters";
import { afterBreakthroughs } from "./breakthroughs";
import { endContract } from "./contracts";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const HOURS_PER_ORBIT = (TICKS_PER_ORBIT * SECONDS_PER_TICK) / 3600;
const LAB = 6;

/** A campaign that has just opened chapter 5, with a lab of two racks holding both crew, roles chosen. */
function opened(seed = 1): Station {
  const base = createCampaign(seed);
  const lab: PlacedModule = {
    id: LAB,
    type: "lab",
    position: { x: 1, y: 6 },
    rotation: 0,
    slots: ["lab-rack", "lab-rack", null, null] as (EquipmentTypeId | null)[],
    hardpoints: [null, null],
    crew: 2,
  };
  const modules = [...base.modules.map((m) => (m.id === 3 ? { ...m, crew: 0 } : m)), lab];
  const ch4 = { ...base, modules, nextModuleId: LAB + 1, campaign: { ...campaign(base), chapter: 4, milestonesMet: CHAPTERS[3]?.milestones.map((_, i) => i) ?? [] } };
  const s = stepChapters(ch4);
  return run({ ...s, campaign: { ...campaign(s), money: 500 } }, { type: "set-roles", scientists: 1 });
}
const offerOf = (station: Station, bloc: BlocId) => campaign(station).board.find((o) => o.contract.breakthrough?.bloc === bloc);
const take = (station: Station, bloc: BlocId) => run(station, { type: "accept-contract", offerId: offerOf(station, bloc)?.offerId ?? -1 });
/** A step of the running programme ended, met or not, as the contracts stage would. */
function ended(station: Station, bloc: BlocId, met: boolean): Station {
  const k = campaign(station).contracts.find((r) => r.contract.breakthrough?.bloc === bloc);
  if (!k) throw new Error("no step running");
  const end = { contract: k.contract, met, text: met ? "Met." : "Failed.", money: met ? k.contract.reward.money : 0, publicInterest: met ? k.contract.reward.publicInterest : -k.contract.penalty.publicInterest };
  const c = endContract({ ...campaign(station), contracts: campaign(station).contracts.filter((r) => r !== k) }, end, station.tick);
  return afterBreakthroughs({ ...station, campaign: c }, [end]);
}

describe("Breakthrough programmes", () => {
  it("are offered from chapter 5, one from each bloc's Flagship sponsor, saying what they're for and all three experiments' demands", () => {
    expect(createCampaign(1).campaign?.board.some((o) => o.contract.breakthrough)).toBe(false);
    const station = advance(opened(), 1);
    for (const bloc of BLOC_IDS) {
      const offer = offerOf(station, bloc);
      expect(offer?.contract.sponsor).toBe(blocFlagship(1, bloc));
      expect(blocOf(campaign(station), offer?.contract.sponsor ?? "")).toBe(bloc);
      expect(offer?.contract.tier).toBe("flagship");
      expect(offer?.contract.brief).toMatch(/1\. 4 orbits of rack time at 18–24 °C; 2\. 8 orbits of rack time at 19–23 °C, undisturbed, its rack running 1\.5 kW hot; 3\. 16 orbits .* never shed through eclipse/);
      expect(offer?.contract.brief).toMatch(/passes at 70%/);
    }
  });

  it("ask more at every step: rack time, a narrower band, no disturbance, then the Long run", () => {
    const steps = [0, 1, 2].map((i) => breakthroughContract(1, "aster", i).experiment);
    expect(steps.map((e) => Math.round((e?.rackHours ?? 0) / HOURS_PER_ORBIT))).toEqual([4, 8, 16]);
    expect(steps.map((e) => (e ? e.maxC - e.minC : 0))).toEqual([6, 4, 4]);
    expect(steps.map((e) => e?.pass)).toEqual([0.7, 0.7, 0.7]);
    expect(steps.map((e) => e?.disturbanceAllowed ?? false)).toEqual([true, false, false]);
    expect(steps.map((e) => e?.longRun ?? false)).toEqual([false, false, true]);
    // Each contract runs long enough for its rack time.
    for (const [i, s] of BREAKTHROUGH.steps.entries()) expect(breakthroughContract(1, "talon", i).orbits).toBeGreaterThan(s.rackOrbits * 1.5);
  });

  it("run one at a time: taking one counts as working for its bloc, and the other's waits on the board", () => {
    const station = advance(opened(), 1);
    const taken = take(station, "aster");
    expect(campaign(taken).breakthrough?.running).toEqual({ bloc: "aster", step: 0 });
    expect(campaign(taken).news.map((n) => n.text).join(" ")).toMatch(/Talon Compact is watching/);
    expect(applyCommand(taken, { type: "accept-contract", offerId: offerOf(taken, "talon")?.offerId ?? -1 })).toMatchObject({ ok: false, reason: "breakthrough-busy" });
    // Board turnover never withdraws them.
    const later = advance(taken, 6 * TICKS_PER_ORBIT);
    expect(offerOf(later, "talon")).toBeDefined();
  });

  it("offer each step once the one before is met; the Long run met is a Breakthrough, with news of what it does on Earth", () => {
    let s = take(advance(opened(), 1), "talon");
    s = advance(ended(s, "talon", true), 1);
    expect(offerOf(s, "talon")?.contract.breakthrough).toEqual({ bloc: "talon", step: 1 });
    s = advance(ended(take(s, "talon"), "talon", true), 1);
    expect(offerOf(s, "talon")?.contract.experiment?.longRun).toBe(true);
    s = take(s, "talon");
    const interest = campaign(s).publicInterest;
    const money = campaign(s).money;
    const done = ended(s, "talon", true);
    expect(campaign(done).breakthrough?.delivered).toEqual(["talon"]);
    expect(campaign(done).breakthrough?.running).toBeUndefined();
    // The Long run's own reward shrinks at high interest (#203); the Breakthrough's doesn't.
    expect(campaign(done).publicInterest).toBeCloseTo(Math.min(100, moveInterest(interest, BREAKTHROUGH.steps[2].reward.publicInterest).interest + BREAKTHROUGH.publicInterest), 6);
    expect(campaign(done).money - money).toBeCloseTo(BREAKTHROUGH.steps[2].reward.money + BREAKTHROUGH.money, 6);
    expect(campaign(done).news.at(-1)?.text).toMatch(/^Breakthrough! .*mend themselves/);
    // Its milestone.
    const index = CHAPTERS[4]?.milestones.findIndex((m) => m.kind === "breakthrough") ?? -1;
    expect(campaign(advance(done, 1)).milestonesMet).toContain(index);
    expect(offerOf(advance(done, 1), "talon")).toBeUndefined();
  });

  it("end on a failed step, offered again after a rest", () => {
    const s = take(advance(opened(), 1), "aster");
    const failed = ended(s, "aster", false);
    expect(campaign(failed).breakthrough?.running).toBeUndefined();
    expect(offerOf(advance(failed, 1), "aster")).toBeUndefined();
    expect(offerOf(advance(failed, 1), "talon")).toBeDefined();
    const rested = advance(failed, BREAKTHROUGH.restOrbits * TICKS_PER_ORBIT + 1);
    expect(offerOf(rested, "aster")?.contract.breakthrough?.step).toBe(0);
  });

  it("let the first step's experiment run on through a disturbance", () => {
    const s = take(advance(opened(), 1), "aster");
    const id = campaign(s).contracts[0]?.id ?? 0;
    // A crowded lab is disturbed.
    const crowded = run({ ...s, modules: s.modules.map((m) => (m.id === LAB ? { ...m, crew: MODULE_TYPES.lab.maxCrew } : m.id === 3 ? m : m)) }, { type: "assign-experiment", contractId: id, rack: { moduleId: LAB, slot: 0 } });
    const e = campaign(advance(crowded, 20)).contracts[0]?.experiment;
    expect(e?.goodTicks).toBe(e?.runTicks);
  });

  it("never let the Long run be paused or moved once it has started", () => {
    let s = advance(opened(), 1);
    s = { ...s, campaign: { ...campaign(s), breakthrough: { rest: {}, delivered: [], running: { bloc: "aster", step: 2 } } } };
    s = advance(s, 1);
    s = take(s, "aster");
    const id = campaign(s).contracts[0]?.id ?? 0;
    // Before it starts, it can go anywhere.
    s = run(s, { type: "assign-experiment", contractId: id, rack: { moduleId: LAB, slot: 1 } }, { type: "assign-experiment", contractId: id, rack: { moduleId: LAB, slot: 0 } });
    s = advance(s, 2);
    expect(applyCommand(s, { type: "assign-experiment", contractId: id, rack: null })).toMatchObject({ ok: false, reason: "long-run" });
    expect(applyCommand(s, { type: "assign-experiment", contractId: id, rack: { moduleId: LAB, slot: 1 } })).toMatchObject({ ok: false, reason: "long-run" });
    // Nor its rack taken out from under it (#220); the other rack can go.
    expect(applyCommand(s, { type: "queue-removal", moduleId: LAB, mount: { kind: "slot", index: 0 } })).toMatchObject({ ok: false, reason: "long-run" });
    expect(applyCommand(s, { type: "queue-removal", moduleId: LAB, mount: { kind: "slot", index: 1 } })).toMatchObject({ ok: true });
  });

  it("are saved, the programme and its steps", () => {
    const s = take(advance(opened(), 1), "aster");
    const loaded = loadStation(saveStation(s));
    if (!loaded.ok) throw new Error("didn't load");
    expect(campaign(loaded.station).breakthrough).toEqual(campaign(s).breakthrough);
    expect(campaign(loaded.station).contracts[0]?.contract.breakthrough).toEqual({ bloc: "aster", step: 0 });
    expect(campaign(loaded.station).contracts[0]?.contract.experiment?.disturbanceAllowed).toBe(true);
  });
});
