// Challenges: goals set in the sandbox. Holds must stay true for the whole
// challenge (with a short grace for lapses); goals must be met before time
// runs out. Abandoning the station fails any challenge.
import {
  MODULE_TYPES,
  EQUIPMENT_TYPES,
  CHALLENGE_LAPSE_TICKS,
  CHALLENGES,
  COLDEST_TARGET,
  NOMINAL_TEMPERATURE,
  SCORE,
  type Challenge,
  type ChallengeId,
  type Goal,
  type Hold,
  type ModuleTypeId,
} from "./content";
import { dataFlows } from "./data";
import { hostedModule } from "./hosting";
import { freeDockingPorts } from "./docking";
import { powerReport, type PowerReport } from "./power";
import { bedsOf, crewOf, peopleOf, type ChallengeRun, type ModuleId, type Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";
import { spaceportBedsSpare } from "./spaceport";

export interface HoldProgress {
  kind: Hold["kind"];
  label: string;
  /** The reading now: crew, racks or °C. */
  value: number;
  met: boolean;
  /** Ticks left before an unmet hold fails the challenge; null while met. */
  ticksToFail: number | null;
}

export interface GoalProgress {
  kind: Goal["kind"];
  label: string;
  value: number;
  target: number;
  met: boolean;
}

export interface ChallengeProgress {
  challenge: Challenge;
  outcome: ChallengeRun["outcome"];
  failedBecause: string | null;
  orbitsDone: number;
  holds: HoldProgress[];
  goals: GoalProgress[];
  /** Once won: what it cost and the points it earned. Null until then. */
  score: ChallengeScore | null;
}

export interface ChallengeScore {
  /** Modules plus every piece of equipment fitted. */
  parts: number;
  /** Orbits from start to finish. */
  orbits: number;
  points: number;
}

/** Points for a won challenge: fewer parts score higher, and goals reward speed (SCORE in content). */
export function scoreOf(station: Station, challenge: Challenge, run: ChallengeRun): ChallengeScore {
  const parts =
    station.modules.length + station.modules.reduce((sum, m) => sum + [...m.slots, ...m.hardpoints].filter(Boolean).length, 0);
  const orbits = ((run.endedTick ?? station.tick) - run.startTick) / TICKS_PER_ORBIT;
  const timePenalty = challenge.goals.length > 0 ? Math.round(SCORE.perOrbitForGoals * orbits) : 0;
  const points = Math.max(SCORE.minimum, SCORE.base - SCORE.perPart * parts - timePenalty);
  return { parts, orbits, points };
}

export function challengeById(id: ChallengeId): Challenge {
  return CHALLENGES.find((c) => c.id === id) as Challenge;
}

/** How a hold kind's fields are kept in a save: a whole number, any number, or a name the game knows. */
export type HoldField = "whole" | "number" | "equipment" | "module";

/**
 * Everything about one kind of hold, in one place: what it says, what it
 * measures, its reading in words, how a save keeps it, and how a complication
 * tightens it (kinds that can't be tightened have no `tighten`).
 */
type HoldOf<K extends Hold["kind"]> = Extract<Hold, { kind: K }>;
const HOLD_KINDS: {
  [K in Hold["kind"]]: {
    label(hold: HoldOf<K>): string;
    /**
     * Its reading. A payload hold reads the Host contract's payload (`host`);
     * with none docked yet, as on an offer, it reads whether the station could
     * look after one now.
     */
    reading(station: Station, hold: HoldOf<K>, power: PowerReport, host?: ModuleId): { value: number; met: boolean };
    /** A reading's value in words, for panels. */
    valueText(value: number): string;
    /** A reading as it stands now, in a few words for a contract's line ("warmest 24.3 °C"). */
    now(value: number): string;
    /** What it asks of the station, in a few words for an offer's Needs line ("2 antennas") (#124). */
    need(hold: HoldOf<K>): string;
    /** The module the hold is about, where there is one: the warmest, or the one that must be online. */
    where?(station: Station, hold: HoldOf<K>): ModuleId | undefined;
    /** Its fields besides `kind`, as a save keeps them. */
    fields: Record<Exclude<keyof HoldOf<K>, "kind">, HoldField>;
    /** A step harder, with the brief blanks that say so; undefined past what's reachable. */
    tighten?(hold: HoldOf<K>): { hold: HoldOf<K>; blanks: Record<string, string> } | undefined;
  };
} = {
  crew: {
    label: (hold) => `${hold.atLeast} crew aboard`,
    reading: (station, hold) => {
      const value = crewOf(station.modules);
      return { value, met: value >= hold.atLeast };
    },
    valueText: String,
    now: String,
    need: (hold) => `${hold.atLeast} crew`,
    fields: { atLeast: "whole" },
    tighten: (hold) => (hold.atLeast + 2 > 8 ? undefined : { hold: { kind: "crew", atLeast: hold.atLeast + 2 }, blanks: { crew: String(hold.atLeast + 2) } }),
  },
  racks: {
    label: (hold) => `${hold.atLeast} ${plural("lab rack", hold.atLeast)} working`,
    reading: (station, hold, power) => {
      const value = Object.values(dataFlows(station, power).modules).reduce((sum, m) => sum + m.racksWorking, 0);
      return { value, met: value >= hold.atLeast };
    },
    valueText: String,
    now: String,
    need: (hold) => `${hold.atLeast} ${plural("lab rack", hold.atLeast)} working`,
    fields: { atLeast: "whole" },
    tighten: (hold) => (hold.atLeast + 2 > 8 ? undefined : { hold: { kind: "racks", atLeast: hold.atLeast + 2 }, blanks: { racks: String(hold.atLeast + 2) } }),
  },
  coolerThan: {
    label: (hold) => `Every module below ${hold.celsius} °C`,
    reading: (station, hold) => {
      const value = Math.max(...station.modules.map((m) => station.temperature[m.id] ?? NOMINAL_TEMPERATURE));
      return { value, met: value < hold.celsius };
    },
    valueText: celsiusText,
    now: (value) => `warmest ${celsiusText(value)}`,
    need: (hold) => `every module below ${hold.celsius} °C`,
    where: (station) => warmestModule(station, station.modules),
    fields: { celsius: "number" },
    tighten: (hold) => (hold.celsius - 2 < COLDEST_TARGET ? undefined : { hold: { kind: "coolerThan", celsius: hold.celsius - 2 }, blanks: { celsius: String(hold.celsius - 2) } }),
  },
  fitted: {
    label: (hold) => `${hold.atLeast} ${plural(EQUIPMENT_TYPES[hold.equipment].name.toLowerCase(), hold.atLeast)} fitted and working`,
    reading: (station, hold, power) => {
      const value = station.modules.reduce(
        (sum, m) => sum + m.hardpoints.filter((e, i) => e === hold.equipment && (power.modules[m.id]?.running.hardpoints[i] ?? false)).length,
        0,
      );
      return { value, met: value >= hold.atLeast };
    },
    valueText: String,
    now: String,
    need: (hold) => `${hold.atLeast} ${plural(EQUIPMENT_TYPES[hold.equipment].name.toLowerCase(), hold.atLeast)}`,
    // One more: a Build contract's sponsor wanting another.
    tighten: (hold) => ({
      hold: { kind: "fitted", equipment: hold.equipment, atLeast: hold.atLeast + 1 },
      blanks: { count: String(hold.atLeast + 1), equipment: plural(EQUIPMENT_TYPES[hold.equipment].name.toLowerCase(), hold.atLeast + 1) },
    }),
    fields: { equipment: "equipment", atLeast: "whole" },
  },
  online: {
    label: (hold) => `The ${MODULE_TYPES[hold.module].name.toLowerCase()} online`,
    reading: (station, hold, power) => {
      const value = station.modules.filter((m) => m.type === hold.module && !m.attachment && (power.modules[m.id]?.powered ?? false)).length;
      return { value, met: value >= 1 };
    },
    valueText: String,
    now: (value) => (value >= 1 ? "online" : "offline"),
    need: (hold) => `the ${MODULE_TYPES[hold.module].name.toLowerCase()} online`,
    where: (station, hold) => station.modules.find((m) => m.type === hold.module && !m.attachment)?.id,
    fields: { module: "module" },
  },
  portsFree: {
    label: (hold) => `${hold.atLeast} docking ${hold.atLeast === 1 ? "port" : "ports"} free`,
    reading: (station, hold) => {
      const value = freeDockingPorts(station);
      return { value, met: value >= hold.atLeast };
    },
    valueText: String,
    now: String,
    need: (hold) => `${hold.atLeast} docking ${hold.atLeast === 1 ? "port" : "ports"} free`,
    fields: { atLeast: "whole" },
  },
  moduleCooler: {
    label: (hold) => `The ${MODULE_TYPES[hold.module].name.toLowerCase()} below ${hold.celsius} °C`,
    reading: (station, hold) => {
      // Without one joined, there's nothing to keep cool: broken.
      const value = warmestOf(station, hold.module);
      return { value, met: value < hold.celsius };
    },
    valueText: celsiusText,
    now: celsiusText,
    need: (hold) => `the ${MODULE_TYPES[hold.module].name.toLowerCase()} below ${hold.celsius} °C`,
    where: (station, hold) => warmestModule(station, station.modules.filter((m) => m.type === hold.module && !m.attachment)),
    fields: { module: "module", celsius: "number" },
  },
  // A Host contract's payload (#147). Before it docks, a free docking port stands in.
  payloadPowered: {
    label: () => "The payload powered",
    reading: (station, _hold, power, host) => {
      if (host === undefined) return portReading(station);
      const value = power.modules[host]?.powered ? 1 : 0;
      return { value, met: value >= 1 };
    },
    valueText: String,
    now: (value) => (value >= 1 ? "powered" : "unpowered"),
    need: () => "a free docking port, powered, for the payload",
    fields: {},
  },
  payloadCooler: {
    label: (hold) => `The payload below ${hold.celsius} °C`,
    reading: (station, hold, _power, host) => {
      // Before it docks: whether the station keeps every module that cool now.
      const value =
        host === undefined
          ? Math.max(...station.modules.map((m) => station.temperature[m.id] ?? NOMINAL_TEMPERATURE))
          : (station.temperature[host] ?? NOMINAL_TEMPERATURE);
      return { value, met: value < hold.celsius };
    },
    valueText: celsiusText,
    now: celsiusText,
    need: (hold) => `cooling to keep the payload below ${hold.celsius} °C`,
    fields: { celsius: "number" },
    tighten: (hold) => (hold.celsius - 2 < COLDEST_TARGET ? undefined : { hold: { kind: "payloadCooler", celsius: hold.celsius - 2 }, blanks: { celsius: String(hold.celsius - 2) } }),
  },
  payloadLinked: {
    label: () => "The payload linked to an antenna",
    reading: (station, _hold, power, host) => {
      const flows = dataFlows(station, power);
      // Before it docks: whether the station has an antenna sending at all.
      const value = host === undefined ? (flows.downlink > 0 ? 1 : 0) : flows.networks.some((n) => n.moduleIds.includes(host) && n.downlink > 0) ? 1 : 0;
      return { value, met: value >= 1 };
    },
    valueText: String,
    now: (value) => (value >= 1 ? "linked" : "no link"),
    need: () => "an antenna for the payload's data",
    fields: {},
  },
  // A Relay contract's (#245): antenna downlink kept free to pass on someone else's signal.
  spareDownlink: {
    label: (hold) => `${hold.atLeast} GB/h of downlink spare`,
    reading: (station, _hold, power) => {
      const flows = dataFlows(station, power);
      const value = Math.max(0, flows.downlink - flows.sending);
      return { value, met: value >= _hold.atLeast };
    },
    valueText: (value) => `${value.toFixed(1)} GB/h`,
    now: (value) => `${value.toFixed(1)} GB/h spare`,
    need: (hold) => `${hold.atLeast} GB/h of antenna downlink spare`,
    fields: { atLeast: "number" },
    // A step more: another antenna's worth.
    tighten: (hold) => ({ hold: { kind: "spareDownlink", atLeast: hold.atLeast + RELAY_STEP }, blanks: { rate: String(hold.atLeast + RELAY_STEP) } }),
  },
  housed: {
    label: () => "A bed for everyone aboard",
    reading: (station) => {
      // Spare beds: below zero, someone has none.
      // Visitors docked at a Spaceport also need beds on the modules joined to it (#257, R33).
      const value = Math.min(bedsOf(station.modules) - peopleOf(station.modules), spaceportBedsSpare(station) ?? Infinity);
      return { value, met: value >= 0 };
    },
    valueText: String,
    now: (value) => (value >= 0 ? `${value} beds spare` : `${-value} short of beds`),
    need: () => "a bed for everyone aboard",
    fields: {},
  },
};

/** A Relay contract's step: one antenna's downlink. */
const RELAY_STEP = EQUIPMENT_TYPES.antenna.downlinkPerHour ?? 3;

/** A free docking port, for a payload that hasn't docked yet. */
function portReading(station: Station): { value: number; met: boolean } {
  const value = freeDockingPorts(station);
  return { value, met: value >= 1 };
}

function celsiusText(value: number): string {
  return Number.isFinite(value) ? `${value.toFixed(1)} °C` : "none joined";
}

const plural = (word: string, n: number) => (n === 1 ? word : `${word}s`);

/** The warmest of these modules; undefined with none. */
function warmestModule(station: Station, modules: Station["modules"]): ModuleId | undefined {
  let best: { id: ModuleId; t: number } | undefined;
  for (const m of modules) {
    const t = station.temperature[m.id] ?? NOMINAL_TEMPERATURE;
    if (!best || t > best.t) best = { id: m.id, t };
  }
  return best?.id;
}

/** The warmest joined module of a type, in °C; Infinity with none joined. Shared with sizing demands. */
export function warmestOf(station: Station, type: ModuleTypeId): number {
  const mine = station.modules.filter((m) => m.type === type && !m.attachment);
  return mine.length === 0 ? Infinity : Math.max(...mine.map((m) => station.temperature[m.id] ?? NOMINAL_TEMPERATURE));
}

const kindOf = (kind: Hold["kind"]) => HOLD_KINDS[kind] as unknown as {
  label(hold: Hold): string;
  reading(station: Station, hold: Hold, power: PowerReport, host?: ModuleId): { value: number; met: boolean };
  valueText(value: number): string;
  now(value: number): string;
  need(hold: Hold): string;
  where?(station: Station, hold: Hold): ModuleId | undefined;
  fields: Record<string, HoldField>;
  tighten?(hold: Hold): { hold: Hold; blanks: Record<string, string> } | undefined;
};

// Shared with contracts, which use the same holds and goals.
export const holdLabel = (hold: Hold): string => kindOf(hold.kind).label(hold);
export const holdReading = (station: Station, hold: Hold, power: PowerReport, host?: ModuleId) => kindOf(hold.kind).reading(station, hold, power, host);
/** Whether a hold is about a Host contract's payload, read only while it's docked (#147). */
export const isPayloadHold = (hold: Hold) => hold.kind === "payloadPowered" || hold.kind === "payloadCooler" || hold.kind === "payloadLinked";
/** A running contract's hold, read against its payload where it has one docked. */
export const contractHoldReading = (station: Station, runId: number, hold: Hold, power: PowerReport) =>
  holdReading(station, hold, power, isPayloadHold(hold) ? hostedModule(station, runId)?.id : undefined);
/** A hold's reading now, in a few words, and the module it is about, if any (#120). */
export const holdNow = (station: Station, hold: Hold, value: number, host?: ModuleId): { now: string; moduleId?: ModuleId } => {
  const kind = kindOf(hold.kind);
  const moduleId = isPayloadHold(hold) ? host : kind.where?.(station, hold);
  return { now: kind.now(value), ...(moduleId === undefined ? {} : { moduleId }) };
};
/** What a hold asks of the station, in a few words (#124). */
export const holdNeed = (hold: Hold): string => kindOf(hold.kind).need(hold);
/** A hold's reading in words, for panels. */
export const holdValueText = (kind: Hold["kind"], value: number): string => kindOf(kind).valueText(value);
/** Every kind of hold the game knows. */
export const holdKinds = (): Hold["kind"][] => Object.keys(HOLD_KINDS) as Hold["kind"][];
/** Whether the game knows a kind of hold. */
export const isHoldKind = (kind: unknown): kind is Hold["kind"] => typeof kind === "string" && Object.hasOwn(HOLD_KINDS, kind);
/** A hold kind's fields besides `kind`, as a save keeps them. */
export const holdFields = (kind: Hold["kind"]): Record<string, HoldField> => kindOf(kind).fields;
/** A hold a step harder, for a complication; undefined if it can't be. */
export const tightenHold = (hold: Hold) => kindOf(hold.kind).tighten?.(hold);

/** A goal's progress, counting only what has happened since `run` began. */
export function goalReading(station: Station, run: { downlinkedAtStart: number }, goal: Goal): GoalProgress {
  const value = station.downlinked - run.downlinkedAtStart;
  return { kind: goal.kind, label: `Send ${goal.atLeast} GB to Earth`, value, target: goal.atLeast, met: value >= goal.atLeast };
}

/** The current challenge's progress, or null in free play. */
export function challengeOf(station: Station, power?: PowerReport): ChallengeProgress | null {
  const run = station.challenge;
  if (!run) return null;
  const challenge = challengeById(run.id);
  const report = power ?? powerReport(station, false);
  const until = run.endedTick ?? station.tick;
  return {
    challenge,
    outcome: run.outcome,
    failedBecause: run.failedBecause,
    orbitsDone: (until - run.startTick) / TICKS_PER_ORBIT,
    holds: challenge.holds.map((hold, i) => {
      const reading = holdReading(station, hold, report);
      const lapse = run.lapses[i] ?? 0;
      return {
        kind: hold.kind,
        label: holdLabel(hold),
        ...reading,
        ticksToFail: reading.met || run.outcome !== "running" ? null : CHALLENGE_LAPSE_TICKS - lapse,
      };
    }),
    goals: challenge.goals.map((goal) => goalReading(station, run, goal)),
    score: run.outcome === "won" ? scoreOf(station, challenge, run) : null,
  };
}

/** Starts a challenge on the station as it stands. */
export function startChallenge(station: Station, id: ChallengeId): ChallengeRun {
  return {
    id,
    startTick: station.tick,
    downlinkedAtStart: station.downlinked,
    lapses: challengeById(id).holds.map(() => 0),
    outcome: "running",
    endedTick: null,
    failedBecause: null,
  };
}

/** One tick of challenge judging, from the tick's starting state like every other system. */
export function stepChallenge(station: Station, power: PowerReport): Pick<Station, "challenge"> {
  const run = station.challenge;
  if (!run || run.outcome !== "running") return { challenge: run };
  const challenge = challengeById(run.id);
  const tick = station.tick + 1;
  const end = (outcome: "won" | "failed", failedBecause: string | null): Pick<Station, "challenge"> => ({
    challenge: { ...run, outcome, endedTick: tick, failedBecause },
  });

  if (station.abandoned) return end("failed", "The station was abandoned.");

  const lapses = challenge.holds.map((hold, i) => (holdReading(station, hold, power).met ? 0 : (run.lapses[i] ?? 0) + 1));
  const broken = lapses.findIndex((lapse) => lapse > CHALLENGE_LAPSE_TICKS);
  if (broken !== -1) {
    const hold = challenge.holds[broken] as Hold;
    return end("failed", `Lost “${holdLabel(hold)}” for more than a quarter orbit.`);
  }

  const goalsMet = challenge.goals.every((goal) => goalReading(station, run, goal).met);
  const timeUp = tick - run.startTick >= challenge.orbits * TICKS_PER_ORBIT;
  if (challenge.goals.length > 0 && goalsMet) return end("won", null);
  if (timeUp) return goalsMet ? end("won", null) : end("failed", "Time ran out before the goal was met.");
  return { challenge: { ...run, lapses } };
}
