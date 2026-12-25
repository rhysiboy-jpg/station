// Breakthrough labs run hot (#200): a programme's later steps make the lab
// rack give off extra heat, so the lab's cooling layout decides whether the
// band holds. The offer says so, and the readout says where heat is held back.
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  BREAKTHROUGH,
  breakthroughContract,
  createCampaign,
  heatHeldBack,
  heatOf,
  offerNeeds,
  powerOf,
  type Command,
  type CommandResult,
  type Contract,
  type EquipmentTypeId,
  type PlacedModule,
  type Station,
} from "./index";
import { experimentHeat } from "./heat";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const LAB = 6;

/** A campaign station with a lab of two racks holding both crew, and radiators enough for it (on the lab, unless `far`). */
function withLab(far = false): Station {
  const start = createCampaign(1);
  // Far: the radiators all sit beyond the lab's one connection.
  const radiators = (m: PlacedModule): PlacedModule =>
    m.type === "truss" ? { ...m, hardpoints: ["solar-panel", "solar-panel", "radiator", "radiator"] } : m.type === "life-support" && far ? { ...m, hardpoints: ["radiator", "radiator"] } : m;
  const base = { ...start, modules: start.modules.map(radiators) };
  const lab: PlacedModule = {
    id: LAB,
    type: "lab",
    position: { x: 0, y: 6 },
    rotation: 0,
    slots: ["lab-rack", "lab-rack", null, null] as (EquipmentTypeId | null)[],
    hardpoints: far ? [null, null] : ["radiator", "radiator"],
    crew: 2,
  };
  return { ...base, modules: [...base.modules.map((m) => (m.id === 3 ? { ...m, crew: 0 } : m)), lab], nextModuleId: LAB + 1 };
}

/** The station running `contract`, its experiment in the lab's first rack. */
function running(station: Station, contract: Contract): Station {
  const c = campaign(station);
  const s = { ...station, campaign: { ...c, board: [{ offerId: 900, contract }, ...c.board] } };
  const taken = run(s, { type: "accept-contract", offerId: 900 });
  const id = campaign(taken).contracts.find((r) => r.contract.id === contract.id)?.id ?? -1;
  return run(taken, { type: "assign-experiment", contractId: id, rack: { moduleId: LAB, slot: 0 } });
}

describe("Breakthrough labs run hot (#200)", () => {
  it("make the rack hotter step by step: none for the first, more for the second, most for the Long run", () => {
    const heats = BREAKTHROUGH.steps.map((_, i) => breakthroughContract(1, "aster", i).experiment?.heatKw ?? 0);
    expect(heats[0]).toBe(0);
    expect(heats[1]).toBeGreaterThan(0);
    expect(heats[2]).toBeGreaterThan(heats[1] as number);
    // The brief says so.
    expect(breakthroughContract(1, "aster", 2).brief).toContain(`${heats[2]} kW hot`);
  });

  it("add their heat to the lab while the rack is powered, and none once unassigned", () => {
    const step = breakthroughContract(1, "aster", 2);
    const s = running(withLab(), step);
    expect(experimentHeat(s, powerOf(s))[LAB]).toBe(step.experiment?.heatKw);
    const without = heatOf(withLab()).modules[LAB]?.made ?? 0;
    expect(heatOf(s).modules[LAB]?.made).toBeCloseTo(without + (step.experiment?.heatKw ?? 0) + powerOf(s).modules[LAB]!.draw - powerOf(withLab()).modules[LAB]!.draw, 6);
    const id = campaign(s).contracts.find((r) => r.contract.id === step.id)?.id ?? -1;
    const paused = { ...s, campaign: { ...campaign(s), contracts: campaign(s).contracts.map((r) => (r.id === id && r.experiment ? { ...r, experiment: { ...r.experiment, rack: null } } : r)) } };
    expect(experimentHeat(paused, powerOf(paused))[LAB]).toBeUndefined();
  });

  it("show the heat in the offer's needs, met only when the lab's cooling could carry it", () => {
    const step = breakthroughContract(1, "aster", 1);
    const need = offerNeeds(withLab(), step).find((n) => n.text.includes("runs hot"));
    expect(need?.text).toContain(`${step.experiment?.heatKw} kW`);
    expect(need?.met).toBe(true);
    const huge: Contract = { ...step, experiment: { ...(step.experiment as NonNullable<Contract["experiment"]>), heatKw: 40 } };
    expect(offerNeeds(withLab(), huge).find((n) => n.text.includes("runs hot"))?.met).toBe(false);
    // The first step makes no extra heat, so it asks for no extra cooling.
    expect(offerNeeds(withLab(), breakthroughContract(1, "aster", 0)).some((n) => n.text.includes("runs hot"))).toBe(false);
  });

  it("judge the lab's cooling with its radiators running, even while they're shed in eclipse (#220)", () => {
    const step = breakthroughContract(1, "aster", 1);
    const power = powerOf(withLab());
    // Every radiator shed, as they might be in eclipse.
    const modules = Object.fromEntries(Object.entries(power.modules).map(([id, p]) => [id, { ...p, running: { ...p.running, hardpoints: p.running.hardpoints.map(() => false) } }]));
    const shed = { ...power, modules };
    expect(offerNeeds(withLab(), step, shed).find((n) => n.text.includes("runs hot"))?.met).toBe(true);
  });

  it("say where the lab's heat is held back when its cooling can't keep up", () => {
    const step = breakthroughContract(1, "aster", 2);
    const hot: Contract = { ...step, id: "hot", experiment: { ...(step.experiment as NonNullable<Contract["experiment"]>), heatKw: 40 } };
    // Too much for every radiator on the station: no connection to blame.
    expect(heatHeldBack(heatOf(running(withLab(), hot)), LAB)).toEqual({ short: true, at: null });
    // Radiators enough, but all beyond the lab's one connection, which can't carry it all.
    const far = running(withLab(true), { ...hot, experiment: { ...(hot.experiment as NonNullable<Contract["experiment"]>), heatKw: 6 } });
    const held = heatHeldBack(heatOf(far), LAB);
    expect(held.short).toBe(true);
    expect([held.at?.a, held.at?.b]).toContain(LAB);
    // A lab whose cooling keeps up isn't held back.
    expect(heatHeldBack(heatOf(withLab()), LAB).short).toBe(false);
    expect(heatHeldBack(heatOf(running(withLab(), step)), LAB).short).toBe(false);
  });
});
