// Experiments (C3): a research contract's lab work, run in a lab rack. Its
// quality is the share of its running time in which the rack was powered,
// tended and its lab in the temperature band and undisturbed. Campaign only.
import {
  EQUIPMENT_TYPES,
  NOMINAL_TEMPERATURE,
  CREW_ROLES,
  passMarkOf,
  RACKS_PER_CREW,
  type Contract,
  type Experiment,
} from "./content";
import { refuse, type ContractResult } from "./contractResult";
import { labDisturbance, type Disturbance } from "./disturbance";
import type { ContractEnding } from "./contracts";
import { crewTending, scientistsTending } from "./jobs";
import type { PowerReport } from "./power";
import type { ModuleId, Station } from "./station";
import { SECONDS_PER_TICK } from "./time";
import { makesData } from "./equipmentRoles";

const TICKS_PER_HOUR = 3600 / SECONDS_PER_TICK;

/** Where an experiment runs: a lab rack's slot. */
export interface RackRef {
  moduleId: ModuleId;
  slot: number;
}

/** A research contract's experiment, as it runs. */
export interface ExperimentRun {
  /** The rack it's assigned to, or null while unassigned or paused. */
  rack: RackRef | null;
  /** Ticks assigned to a rack: the quality's denominator. */
  runTicks: number;
  /** Ticks in which every condition held. */
  goodTicks: number;
  /** Ticks the rack was working on it (powered and tended). */
  progressTicks: number;
  /**
   * Once passed, its results (#220): the lab they wait in, and GB of them sent so far. Antennas on that lab's
   * data network send them ahead of stored data; null while it runs.
   */
  sending: { lab: ModuleId; sent: number } | null;
}

export interface ExperimentProgress {
  rack: RackRef | null;
  rackHours: number;
  hoursDone: number;
  /** Share of run time with every condition held, or null before it has run. */
  quality: number | null;
  /** Unassigned; running; waiting (assigned, but the rack isn't working); sending (passed, data on its way). */
  stage: "unassigned" | "running" | "waiting" | "sending";
  conditions: { powered: boolean; tended: boolean; scientist: boolean; temperature: { value: number; min: number; max: number; met: boolean }; disturbed: Disturbance | null };
  /** The quality it needs to pass. */
  pass: number;
  dataSent: number;
  dataGB: number;
}

/** Whether a rack is powered and tended now, its lab's temperature against a band, and whether the lab is disturbed (#146). */
export function rackConditions(station: Station, power: PowerReport, rack: RackRef | null, e: Experiment) {
  const module = rack && station.modules.find((m) => m.id === rack.moduleId);
  const value = module ? (station.temperature[module.id] ?? NOMINAL_TEMPERATURE) : NOMINAL_TEMPERATURE;
  const temperature = { value, min: e.minC, max: e.maxC, met: value >= e.minC && value <= e.maxC };
  const disturbed = module ? labDisturbance(station, module.id) : null;
  if (!module || !rack || !makesData(module.slots[rack.slot])) return { powered: false, tended: false, scientist: false, temperature, disturbed };
  const running = power.modules[module.id]?.running.slots ?? [];
  const powered = running[rack.slot] === true;
  // Crew tend a module's working racks in slot order (as data does).
  const before = module.slots.filter((s, i) => i < rack.slot && makesData(s) && running[i]).length;
  const tended = powered && before < crewTending(station, module) * RACKS_PER_CREW;
  // Scientists tend the first racks (#172), and run them a quarter faster.
  const scientist = tended && before < scientistsTending(station, module) * RACKS_PER_CREW;
  return { powered, tended, scientist, temperature, disturbed };
}

export function experimentProgress(station: Station, power: PowerReport, run: ExperimentRun, e: Experiment): ExperimentProgress {
  const conditions = rackConditions(station, power, run.rack, e);
  const sending = run.sending !== null;
  return {
    rack: run.rack,
    rackHours: e.rackHours,
    hoursDone: run.progressTicks / TICKS_PER_HOUR,
    quality: run.runTicks > 0 ? run.goodTicks / run.runTicks : null,
    stage: sending ? "sending" : !run.rack ? "unassigned" : conditions.powered && conditions.tended ? "running" : "waiting",
    conditions,
    pass: passMarkOf(e),
    dataSent: run.sending?.sent ?? 0,
    dataGB: e.dataGB,
  };
}

/** Puts a research contract's experiment in a lab rack, moves it, or pauses it (null), keeping its progress. */
export function assignExperiment(station: Station, contractId: number, rack: RackRef | null): ContractResult {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Experiments are part of the campaign.");
  const run = c.contracts.find((r) => r.id === contractId);
  if (!run) return refuse("no-such-contract", "There's no such contract running.");
  if (!run.experiment || run.experiment.sending !== null) return refuse("no-experiment", "That contract has no experiment left to run.");
  if (rack) {
    const module = station.modules.find((m) => m.id === rack.moduleId);
    if (!module || !makesData(module.slots[rack.slot])) return refuse("not-a-rack", `An experiment runs in a ${EQUIPMENT_TYPES["lab-rack"].name.toLowerCase()}.`);
    if (module.type !== "lab") return refuse("not-in-lab", "Experiments run in lab racks fitted in a lab.");
    const busy = c.contracts.some((r) => r !== run && r.experiment?.rack?.moduleId === rack.moduleId && r.experiment.rack.slot === rack.slot);
    if (busy) return refuse("rack-busy", "That rack is already running another experiment.");
  }
  // The Long run (#174) can't be paused or moved once it has started.
  if (run.contract.experiment?.longRun && run.experiment.rack && run.experiment.runTicks > 0) {
    return refuse("long-run", "The Long run can't be paused or moved once it has started.");
  }
  const experiment = { ...run.experiment, rack };
  return { ok: true, station: { ...station, campaign: { ...c, contracts: c.contracts.map((r) => (r === run ? { ...r, experiment } : r)) } } };
}

/** A passed experiment's reward scales with its quality. */
export function delivered(contract: Contract, quality: number): ContractEnding {
  const money = contract.reward.money * quality;
  return {
    text: `${contract.sponsor}: “${contract.title}” is delivered at ${Math.round(quality * 100)}% quality. $${money.toFixed(1)}M paid.`,
    money,
    publicInterest: contract.reward.publicInterest * quality,
  };
}

/** A finished experiment below its pass mark: it costs the contract's penalty. */
export function failedQuality(contract: Contract, quality: number): ContractEnding {
  const needed = Math.round((contract.experiment ? passMarkOf(contract.experiment) : 0) * 100);
  return {
    text: `${contract.sponsor}: “${contract.title}” failed at ${Math.round(quality * 100)}% quality, below the ${needed}% it needed.`,
    reason: `its quality was ${Math.round(quality * 100)}%, below the ${needed}% it needed`,
    money: -contract.penalty.money,
    publicInterest: -contract.penalty.publicInterest,
  };
}

/** What one tick does to an experiment: it runs on, is delivered, fails its quality, or runs out of time. */
export type ExperimentStep =
  | { kind: "running"; experiment: ExperimentRun }
  | { kind: "delivered"; quality: number }
  | { kind: "failed"; quality: number }
  | { kind: "missed"; reason: string };

/**
 * One tick of an experiment, from the tick's starting state: while it runs, a
 * tick in a working rack counts towards its hours, and towards its quality if
 * every condition held and its lab wasn't disturbed. Passed, it sends its own results (`sentNow` GB this
 * tick, from `resultsSending`); once they're all sent, it's delivered.
 */
export function stepExperiment(before: Station, power: PowerReport, e: ExperimentRun, experiment: Experiment, timeUp: boolean, sentNow = 0): ExperimentStep {
  const quality = e.runTicks > 0 ? e.goodTicks / e.runTicks : 0;
  if (e.sending !== null) {
    const sent = e.sending.sent + sentNow;
    if (sent >= experiment.dataGB - 1e-9) return { kind: "delivered", quality };
    if (timeUp) return { kind: "missed", reason: "its results didn't reach Earth in time" };
    return { kind: "running", experiment: { ...e, sending: { ...e.sending, sent } } };
  }
  let next = e;
  if (e.rack) {
    const at = rackConditions(before, power, e.rack, experiment);
    const working = at.powered && at.tended;
    next = {
      ...e,
      runTicks: e.runTicks + 1,
      progressTicks: e.progressTicks + (working ? (at.scientist ? 1 + CREW_ROLES.scientistRackBoost : 1) : 0),
      // A disturbed tick is a bad tick, like one without power (#146).
      // A Breakthrough programme's first step allows it (#174).
      goodTicks: e.goodTicks + (working && at.temperature.met && (!at.disturbed || experiment.disturbanceAllowed) ? 1 : 0),
    };
  }
  if (next.progressTicks >= experiment.rackHours * TICKS_PER_HOUR) {
    const q = next.goodTicks / next.runTicks;
    if (q < passMarkOf(experiment)) return { kind: "failed", quality: q };
    return { kind: "running", experiment: { ...next, rack: null, sending: { lab: e.rack?.moduleId ?? -1, sent: 0 } } };
  }
  if (timeUp) return { kind: "missed", reason: "the experiment didn't finish in time" };
  return { kind: "running", experiment: next };
}
