// Contracts generated from templates (spec: docs/specs/contract-variety.md).
// A template is filled in for the station as it is: demands at, or a step
// beyond, what it meets, never past what it could reach by ordering; numbers
// rounded to values a person would ask for; a sponsor from the campaign's own
// cast; and a reward that grows with how far the demands go beyond what the
// station already meets.
import {
  BOARD,
  CONTRACTS,
  EQUIPMENT_TYPES,
  NOMINAL_TEMPERATURE,
  STANDING,
  UNLOCKS,
  type Complication,
  type Contract,
  type EquipmentType,
  type Goal,
  type Hold,
  type RewardChoice,
  type UnlockId,
  MODULE_TYPES,
  type EquipmentTypeId,
  type ModuleTypeId,
} from "./content";
import { nextRandom } from "./random";
import { freeDockingPorts } from "./docking";
import { hardpointsOf } from "./equipment";
import { crewOf, type Station } from "./station";
import { SECONDS_PER_TICK, TICKS_PER_ORBIT } from "./time";
import { CONTRACT_TEMPLATES, SPONSOR_WORDS, SPONSORS_PER_KIND, type ComplicationTemplate, type ContractTemplate, type SponsorKind } from "./templates";

/** What the station can do now, for sizing demands. */
export interface Capability {
  crew: number;
  /** Lab racks fitted, and waiting in the hold. */
  racks: number;
  /** A lab joined, docking, waiting to dock, or on a launch. */
  lab: boolean;
  /** GB it can send in an orbit with the antennas it has; one antenna's worth if it has none (it can order one). */
  downlinkPerOrbit: number;
  /** The warmest module now, in °C. */
  hottest: number;
  /** Unlocks with a price, available and not yet developed or developing: a reward can be money off one. */
  unlocks: UnlockId[];
  /** Standing with each sponsor, by name: 0 new, 1 trusted, 2 favoured. Absent is new. */
  standing?: Record<string, number>;
  /** External equipment fitted on hardpoints, by type. */
  fitted?: Partial<Record<EquipmentTypeId, number>>;
  /** Hardpoints free to fit something on. */
  freeHardpoints?: number;
  /** Joined modules, by type. */
  modules?: Partial<Record<ModuleTypeId, number>>;
  /** The warmest module of each joined type, in °C. */
  warmest?: Partial<Record<ModuleTypeId, number>>;
  /** Docking ports free for a visiting vehicle. */
  freePorts?: number;
}

const HOURS_PER_ORBIT = (TICKS_PER_ORBIT * SECONDS_PER_TICK) / 3600;

export function capabilityOf(station: Station): Capability {
  const c = station.campaign;
  const fitted = station.modules.flatMap((m) => [...m.slots, ...m.hardpoints]);
  const antenna = (EQUIPMENT_TYPES.antenna as EquipmentType).downlinkPerHour ?? 0;
  const antennas = fitted.filter((e) => e === "antenna").length;
  return {
    crew: crewOf(station.modules),
    racks: fitted.filter((e) => e === "lab-rack").length + (c?.cargo.equipment["lab-rack"] ?? 0),
    lab:
      station.modules.some((m) => m.type === "lab") ||
      (c?.arrivals.some((a) => a.module === "lab") ?? false) ||
      (c?.launches.some((l) => l.manifest.module === "lab") ?? false),
    downlinkPerOrbit: Math.max(1, antennas) * antenna * HOURS_PER_ORBIT,
    hottest: Math.max(NOMINAL_TEMPERATURE, ...station.modules.map((m) => station.temperature[m.id] ?? NOMINAL_TEMPERATURE)),
    unlocks: (Object.keys(UNLOCKS) as UnlockId[]).filter(
      (id) =>
        UNLOCKS[id].price > 0 &&
        UNLOCKS[id].chapter <= (c?.chapter ?? 1) &&
        !(c?.developed.includes(id) ?? false) &&
        !(c?.developing.some((d) => d.id === id) ?? false),
    ),
    standing: c?.standing ?? {},
    ...layoutOf(station),
  };
}

/** What the station's layout offers, for sizing layout-based demands. */
function layoutOf(station: Station): Pick<Capability, "fitted" | "freeHardpoints" | "modules" | "warmest" | "freePorts"> {
  const joined = station.modules.filter((m) => !m.attachment);
  const fitted: Partial<Record<EquipmentTypeId, number>> = {};
  const modules: Partial<Record<ModuleTypeId, number>> = {};
  const warmest: Partial<Record<ModuleTypeId, number>> = {};
  let freeHardpoints = 0;
  for (const m of joined) {
    for (const e of m.hardpoints) if (e) fitted[e] = (fitted[e] ?? 0) + 1;
    freeHardpoints += hardpointsOf(station, m).filter((h) => !h.equipment && !h.blocked && !h.taken).length;
    modules[m.type] = (modules[m.type] ?? 0) + 1;
    warmest[m.type] = Math.max(warmest[m.type] ?? -Infinity, station.temperature[m.id] ?? NOMINAL_TEMPERATURE);
  }
  return { fitted, freeHardpoints, modules, warmest, freePorts: freeDockingPorts(station) };
}

/** A campaign's cast of sponsors: a few of each kind, drawn from its seed, the same every time. */
export function sponsorsFor(seed: number): Record<SponsorKind, string[]> {
  let state = (seed ^ 0x5bd1e995) >>> 0;
  const draw = () => {
    const r = nextRandom(state);
    state = r.state;
    return r.value;
  };
  const cast = {} as Record<SponsorKind, string[]>;
  for (const kind of Object.keys(SPONSOR_WORDS) as SponsorKind[]) {
    const words = SPONSOR_WORDS[kind];
    const pool = [...words.first];
    const names: string[] = [];
    while (names.length < SPONSORS_PER_KIND && pool.length > 0) {
      const [first] = pool.splice(Math.floor(draw() * pool.length), 1);
      const last = words.last.length > 0 ? ` ${words.last[Math.floor(draw() * words.last.length)]}` : "";
      names.push(`${first}${last}`);
    }
    cast[kind] = names;
  }
  return cast;
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step;
const halfMillion = (n: number) => Math.max(0.5, roundTo(n, 0.5));

/**
 * Fills a template in for the station. `draw` gives numbers in [0, 1) from the
 * campaign's seeded generator; `serial` makes the contract's id unique.
 */
export function generateContract(template: ContractTemplate, cap: Capability, cast: Record<SponsorKind, string[]>, draw: () => number, serial: number): Contract {
  const between = ([lo, hi]: [number, number]) => lo + Math.floor(draw() * (hi - lo + 1));
  const orbits = between(template.orbits);
  const blanks: Record<string, string> = { orbits: String(orbits) };
  const holds: Hold[] = [];
  const goals: Goal[] = [];
  let experiment: Contract["experiment"];
  let difficulty = 0;
  let alreadyMet = true;
  // The sponsor first: standing with them shapes what they ask and pay.
  const names = cast[template.sponsor];
  const first = names[Math.floor(draw() * names.length)] ?? "Independent";
  const sponsor = template.trade ? `${first} ${template.trade}` : first;
  const level = Math.min(STANDING.levels.length - 1, Math.max(0, cap.standing?.[sponsor] ?? 0));

  for (const demand of template.demands) {
    // A step beyond what it meets, half the time; more often for a trusted
    // sponsor, and a favoured one may ask two.
    const step = draw() >= 1 - (STANDING.stepChance[level] ?? 0.5) ? (level >= 2 && draw() >= 0.5 ? 2 : 1) : 0;
    if (demand.kind === "crew") {
      const n = Math.min(8, Math.ceil((Math.max(2, cap.crew) + 2 * step) / 2) * 2);
      holds.push({ kind: "crew", atLeast: n });
      blanks.crew = String(n);
      difficulty += Math.max(0, n - cap.crew) / 2;
      alreadyMet &&= cap.crew >= n;
    } else if (demand.kind === "racks") {
      const n = Math.min(8, Math.max(2, Math.ceil((cap.racks + 2 * step) / 2) * 2));
      holds.push({ kind: "racks", atLeast: n });
      blanks.racks = String(n);
      difficulty += Math.max(0, n - cap.racks) / 2 + 1;
      alreadyMet = false;
    } else if (demand.kind === "coolerThan") {
      const celsius = Math.min(27, Math.max(20, Math.ceil(cap.hottest) + 2 - 2 * step));
      holds.push({ kind: "coolerThan", celsius });
      blanks.celsius = String(celsius);
      const met = cap.hottest < celsius - 0.5;
      difficulty += met ? 0.5 : 1 + Math.max(0, Math.ceil(cap.hottest) - celsius) / 2;
      alreadyMet &&= met;
    } else if (demand.kind === "downlinked") {
      const gb = Math.max(5, roundTo(cap.downlinkPerOrbit * orbits * (0.3 + 0.3 * step), 5));
      goals.push({ kind: "downlinked", atLeast: gb });
      blanks.gb = String(gb);
      difficulty += 1 + step;
      alreadyMet = false;
    } else if (demand.kind === "fitted") {
      // What it has, and one or two more where it has free hardpoints; at least one.
      const have = cap.fitted?.[demand.equipment] ?? 0;
      const n = Math.max(1, have + Math.min(cap.freeHardpoints ?? 0, 1 + step));
      holds.push({ kind: "fitted", equipment: demand.equipment, atLeast: n });
      const name = EQUIPMENT_TYPES[demand.equipment].name.toLowerCase();
      Object.assign(blanks, { count: String(n), equipment: n === 1 ? name : `${name}s` });
      difficulty += Math.max(0, n - have) + 0.5;
      alreadyMet &&= have >= n;
    } else if (demand.kind === "online") {
      const module = oneOf(demand.modules, cap, draw);
      holds.push({ kind: "online", module });
      blanks.module = MODULE_TYPES[module].name.toLowerCase().replace(/ module$/, "");
      const has = (cap.modules?.[module] ?? 0) > 0;
      difficulty += has ? 0.5 : 2;
      alreadyMet &&= has;
    } else if (demand.kind === "portsFree") {
      const free = cap.freePorts ?? 0;
      const n = Math.max(1, Math.min(Math.max(1, free), 1 + step));
      holds.push({ kind: "portsFree", atLeast: n });
      blanks.ports = n === 1 ? "1 docking port" : `${n} docking ports`;
      // Ports kept free can't take cargo ships.
      difficulty += 1 + Math.max(0, n - free);
      alreadyMet &&= free >= n;
    } else if (demand.kind === "moduleCooler") {
      const module = oneOf(demand.modules, cap, draw);
      const warm = cap.warmest?.[module] ?? NOMINAL_TEMPERATURE;
      const celsius = Math.min(26, Math.max(18, Math.ceil(warm) + 1 - 2 * step));
      holds.push({ kind: "moduleCooler", module, celsius });
      Object.assign(blanks, { module: MODULE_TYPES[module].name.toLowerCase().replace(/ module$/, ""), celsius: String(celsius) });
      const met = warm < celsius - 0.5 && (cap.modules?.[module] ?? 0) > 0;
      difficulty += met ? 0.5 : 1 + Math.max(0, Math.ceil(warm) - celsius) / 2;
      alreadyMet &&= met;
    } else {
      const hours = between(demand.rackHours);
      const width = between(demand.bandWidth);
      const min = NOMINAL_TEMPERATURE - Math.floor(width / 2);
      experiment = { rackHours: hours, minC: min, maxC: min + width, dataGB: between(demand.dataGB) };
      Object.assign(blanks, { hours: String(hours), min: String(min), max: String(min + width) });
      difficulty += Math.max(0, (hours - 3) / 3) + Math.max(0, (5 - width) / 2) + step;
      alreadyMet = false;
    }
  }

  const fill = (text: string) => text.replace(/\{(\w+)\}/g, (_, key: string) => blanks[key] ?? `{${key}}`);
  const title = template.titles[Math.floor(draw() * template.titles.length)] as string;
  const brief = fill(template.briefs[Math.floor(draw() * template.briefs.length)] as string);
  const r = template.reward;
  let money = halfMillion((r.base + r.perDifficulty * difficulty + r.perOrbit * orbits) * (1 + STANDING.rewardPerLevel * level));
  // A contract the station already meets pays little.
  if (alreadyMet) money = Math.min(money, 5);
  const publicInterest =
    template.kind === "research" ? Math.round((r.publicInterest + difficulty) * (1 + STANDING.rewardPerLevel * level)) : r.publicInterest;
  // Some commercial work offers a choice of reward: its money, public interest, or money off an unlock.
  let rewardChoices: RewardChoice[] | undefined;
  if (template.kind === "commercial" && draw() < BOARD.rewardChoiceShare) {
    rewardChoices = [{ kind: "money", money }, { kind: "interest", publicInterest: Math.max(1, Math.round(money / 2)) }];
    const unlock = cap.unlocks[Math.floor(draw() * cap.unlocks.length)];
    if (unlock) rewardChoices.push({ kind: "discount", unlock, money: halfMillion(Math.min(UNLOCKS[unlock].price, money * 1.5)) });
  }
  // About a third carry a complication, partway through.
  let complication: Complication | undefined;
  if (template.complications.length > 0 && draw() < BOARD.complicationShare) {
    const pick = template.complications[Math.floor(draw() * template.complications.length)] as ComplicationTemplate;
    complication = complicate(pick, { orbits, holds, goals, experiment, money, publicInterest, kind: template.kind }, cap, draw);
  }
  return {
    id: `${template.id}#${serial}`,
    template: template.id,
    kind: template.kind,
    sponsor,
    title,
    brief,
    orbits,
    holds,
    goals,
    ...(experiment ? { experiment } : {}),
    reward: { money, publicInterest },
    ...(rewardChoices ? { rewardChoices } : {}),
    ...(complication ? { complication } : {}),
    penalty:
      template.kind === "research"
        ? { money: 0, publicInterest: Math.max(1, Math.round(publicInterest * template.penaltyShare)) }
        : { money: halfMillion(money * template.penaltyShare), publicInterest: 0 },
  };
}

/**
 * Fills a complication in for a contract: when it comes, what it changes and
 * what it pays. None when there's no room left to tighten.
 */
function complicate(
  t: ComplicationTemplate,
  k: { orbits: number; holds: Hold[]; goals: Goal[]; experiment: Contract["experiment"]; money: number; publicInterest: number; kind: Contract["kind"] },
  cap: Capability,
  draw: () => number,
): Complication | undefined {
  const [lo, hi] = t.at;
  const at = Math.round((lo + draw() * (hi - lo)) * 100) / 100;
  const blanks: Record<string, string> = {};
  const change: Omit<Complication, "kind" | "at" | "text" | "reward"> = { orbits: 0 };
  if (t.kind === "extension") {
    change.orbits = t.orbits[0] + Math.floor(draw() * (t.orbits[1] - t.orbits[0] + 1));
    blanks.orbits = String(change.orbits);
    if (k.experiment) {
      change.rackHours = Math.max(1, Math.round(k.experiment.rackHours / 2));
      blanks.hours = String(change.rackHours);
    }
  } else if (t.kind === "tighter") {
    const h = k.holds[0];
    if (!h) return undefined;
    if (h.kind === "coolerThan") {
      if (h.celsius - 2 < 20) return undefined;
      change.hold = { kind: "coolerThan", celsius: h.celsius - 2 };
      blanks.celsius = String(h.celsius - 2);
    } else if (h.kind === "crew" || h.kind === "racks") {
      if (h.atLeast + 2 > 8) return undefined;
      change.hold = { kind: h.kind, atLeast: h.atLeast + 2 };
      blanks[h.kind] = String(h.atLeast + 2);
    } else return undefined;
  } else {
    change.downlinkGB = Math.max(5, roundTo(cap.downlinkPerOrbit * k.orbits * 0.25, 5));
    blanks.gb = String(change.downlinkGB);
  }
  const text = (t.texts[Math.floor(draw() * t.texts.length)] as string).replace(/\{(\w+)\}/g, (_, key: string) => blanks[key] ?? `{${key}}`);
  const reward =
    k.kind === "research"
      ? { money: 0, publicInterest: Math.max(1, Math.round(k.publicInterest * t.payShare)) }
      : { money: halfMillion(k.money * t.payShare), publicInterest: 0 };
  return { kind: t.kind, at, text, ...change, reward };
}

/** One of a demand's modules: one the station has joined, if it has any of them. */
function oneOf(modules: ModuleTypeId[], cap: Capability, draw: () => number): ModuleTypeId {
  const had = modules.filter((m) => (cap.modules?.[m] ?? 0) > 0);
  const from = had.length > 0 ? had : modules;
  return from[Math.floor(draw() * from.length)] as ModuleTypeId;
}

/** Templates a board may draw from in this chapter. */
export const templatesFor = (chapter: number) => CONTRACT_TEMPLATES.filter((t) => t.fromChapter <= chapter);

/** The hand-written starters that open the first board. */
export const starters = (): Contract[] => CONTRACTS.filter((k) => "starter" in k && k.starter);

/** Story contracts: the hand-written ones, offered in their chapter (or any, without one). */
export const storiesFor = (chapter: number): Contract[] => CONTRACTS.filter((k) => !("fromChapter" in k) || k.fromChapter <= chapter);

/** Whether a template's contracts need a lab (an experiment). */
export const needsLab = (t: ContractTemplate) => t.demands.some((d) => d.kind === "experiment");

/** A template's or hand-written contract's key, for resting and no repeats on a board. */
export const templateOf = (k: Contract) => k.template ?? k.id;

