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
  UNLOCKS,
  type Contract,
  type EquipmentType,
  type Goal,
  type Hold,
  type RewardChoice,
  type UnlockId,
} from "./content";
import { nextRandom } from "./random";
import { crewOf, type Station } from "./station";
import { SECONDS_PER_TICK, TICKS_PER_ORBIT } from "./time";
import { CONTRACT_TEMPLATES, SPONSOR_WORDS, SPONSORS_PER_KIND, type ContractTemplate, type SponsorKind } from "./templates";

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
  };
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

  for (const demand of template.demands) {
    // A step beyond what it meets, half the time.
    const step = draw() < 0.5 ? 0 : 1;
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
  const names = cast[template.sponsor];
  const first = names[Math.floor(draw() * names.length)] ?? "Independent";
  const sponsor = template.trade ? `${first} ${template.trade}` : first;

  const r = template.reward;
  let money = halfMillion(r.base + r.perDifficulty * difficulty + r.perOrbit * orbits);
  // A contract the station already meets pays little.
  if (alreadyMet) money = Math.min(money, 5);
  const publicInterest = template.kind === "research" ? Math.round(r.publicInterest + difficulty) : r.publicInterest;
  // Some commercial work offers a choice of reward: its money, public interest, or money off an unlock.
  let rewardChoices: RewardChoice[] | undefined;
  if (template.kind === "commercial" && draw() < BOARD.rewardChoiceShare) {
    rewardChoices = [{ kind: "money", money }, { kind: "interest", publicInterest: Math.max(1, Math.round(money / 2)) }];
    const unlock = cap.unlocks[Math.floor(draw() * cap.unlocks.length)];
    if (unlock) rewardChoices.push({ kind: "discount", unlock, money: halfMillion(Math.min(UNLOCKS[unlock].price, money * 1.5)) });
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
    penalty:
      template.kind === "research"
        ? { money: 0, publicInterest: Math.max(1, Math.round(publicInterest * template.penaltyShare)) }
        : { money: halfMillion(money * template.penaltyShare), publicInterest: 0 },
  };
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

