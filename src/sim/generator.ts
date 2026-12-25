// Contracts generated from templates (spec: docs/specs/contract-variety.md).
// A template is filled in for the station as it is: demands at, or a step
// beyond, what it meets, never past what it could reach by ordering; numbers
// rounded to values a person would ask for; a sponsor from the campaign's own
// cast; and a reward that grows with how far the demands go beyond what the
// station already meets.
import {
  BOARD,
  CONTRACTS,
  PROGRAMMES,
  EQUIPMENT_TYPES,
  COLDEST_TARGET,
  FLAGSHIP_EXPERIMENT,
  HOSTING,
  REWARDS_IN_KIND,
  RETAINER,
  CONTROVERSIAL,
  RUSH,
  type HostTerms,
  NOMINAL_TEMPERATURE,
  LEANING,
  SPONSOR_TIERS,
  STANDING,
  STORY_SPONSORS,
  UNLOCKS,
  TOURISM,
  type Complication,
  type ContractWork,
  type Leaning,
  type LeaningReward,
  type SponsorTier,
  type Contract,
  type EquipmentType,
  type Goal,
  type Hold,
  type RewardChoice,
  type UnlockId,
  MODULE_TYPES,
  type EquipmentTypeId,
  type ModuleTypeId,
  type OrbitType,
} from "./content";
import { randomStream } from "./random";
import { tightenHold, warmestOf } from "./challenge";
import { does } from "./equipmentRoles";
import { freeDockingPorts } from "./docking";
import { hardpointFree, hardpointsOf, pieceProblem, withMount } from "./equipment";
import { bedsOf, crewOf, hasOrGetsLab, peopleOf, type Station } from "./station";
import { SECONDS_PER_TICK, TICKS_PER_ORBIT } from "./time";
import { CAST_TIERS, CONTRACTOR_VOICE, KIND_TIERS, CONTRACT_TEMPLATES, SPONSOR_VOICES, SPONSOR_WORDS, type ComplicationTemplate, type ContractTemplate, type Demand, type SponsorKind } from "./templates";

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
  /** How many more could be fitted of a piece longer than a cell (E2b, #352), by type: fewer than the hardpoints free. */
  room?: Partial<Record<EquipmentTypeId, number>>;
  /** Joined modules, by type. */
  modules?: Partial<Record<ModuleTypeId, number>>;
  /** The warmest module of each joined type, in °C. */
  warmest?: Partial<Record<ModuleTypeId, number>>;
  /** Docking ports free for a visiting vehicle. */
  freePorts?: number;
  /** Public interest now, which opens the bigger sponsor tiers. Absent is 0: Local sponsors only. */
  publicInterest?: number;
  /** Beds free beyond everyone aboard, for visitors (#147). Absent is none. */
  spareBeds?: number;
  /** An antenna fitted, for a payload's data link. */
  antenna?: boolean;
  /** The chapter, from which rewards in kind change (#242). Absent is 1. */
  chapter?: number;
  /** GB/h its antennas could send beyond what its data makers make (#245). Absent is none. */
  spareDownlink?: number;
}

const HOURS_PER_ORBIT = (TICKS_PER_ORBIT * SECONDS_PER_TICK) / 3600;

export function capabilityOf(station: Station): Capability {
  const c = station.campaign;
  const fitted = station.modules.flatMap((m) => [...m.slots, ...m.hardpoints]);
  // What it can send: its data senders, or one antenna's worth if it has none (it can order one).
  const sent = fitted.reduce((sum, e) => sum + (e && does(e, "sends-data") ? (EQUIPMENT_TYPES[e] as EquipmentType).downlinkPerHour ?? 0 : 0), 0);
  const oneAntenna = (EQUIPMENT_TYPES.antenna as EquipmentType).downlinkPerHour ?? 0;
  return {
    crew: crewOf(station.modules),
    // Data makers fitted, and waiting in the hold.
    racks:
      fitted.filter((e) => e && does(e, "makes-data")).length +
      Object.entries(c?.cargo.equipment ?? {}).reduce((n, [e, count]) => n + (does(e as EquipmentTypeId, "makes-data") ? (count ?? 0) : 0), 0),
    lab: hasOrGetsLab(station),
    downlinkPerOrbit: Math.max(oneAntenna, sent) * HOURS_PER_ORBIT,
    hottest: Math.max(NOMINAL_TEMPERATURE, ...station.modules.map((m) => station.temperature[m.id] ?? NOMINAL_TEMPERATURE)),
    unlocks: (Object.keys(UNLOCKS) as UnlockId[]).filter(
      (id) =>
        UNLOCKS[id].price > 0 &&
        UNLOCKS[id].chapter <= (c?.chapter ?? 1) &&
        !(c?.developed.includes(id) ?? false) &&
        !(c?.developing.some((d) => d.id === id) ?? false),
    ),
    standing: c?.standing ?? {},
    publicInterest: c?.publicInterest ?? 0,
    spareBeds: Math.max(0, bedsOf(station.modules) - peopleOf(station.modules)),
    antenna: fitted.includes("antenna"),
    chapter: c?.chapter ?? 1,
    spareDownlink: Math.max(0, sent - fitted.reduce((sum, e) => sum + (e && does(e, "makes-data") ? ((EQUIPMENT_TYPES[e] as EquipmentType).dataPerHour ?? 0) : 0), 0)),
    ...layoutOf(station),
  };
}

/** How many more of a piece the station has room for, each taking its cells from the next. */
function roomForMore(station: Station, equipment: EquipmentTypeId): number {
  let trial = station;
  let count = 0;
  for (const { id, attachment, hardpoints } of station.modules) {
    if (attachment) continue;
    for (const index of hardpoints.keys()) {
      const m = trial.modules.find((x) => x.id === id);
      const h = m && hardpointsOf(trial, m)[index];
      if (!h || !hardpointFree(h) || pieceProblem(trial, m, index, equipment)) continue;
      trial = { ...trial, modules: trial.modules.map((x) => (x === m ? withMount(m, { kind: "hardpoint", index }, equipment) : x)) };
      count += 1;
    }
  }
  return count;
}

/** How many more of a piece could be fitted, where the station's hardpoints are free. */
const spotsFor = (cap: Capability, equipment: EquipmentTypeId): number => cap.room?.[equipment] ?? cap.freeHardpoints ?? 0;

/**
 * What the station's layout offers, for sizing layout-based demands. How warm
 * a module type runs and the ports free are the very readings its holds are
 * judged by. Equipment counts what's mounted (working or not) and free
 * hardpoints count room to fit more: sizing asks what the station could do,
 * where the hold judges what it does.
 */
function layoutOf(station: Station): Pick<Capability, "fitted" | "freeHardpoints" | "room" | "modules" | "warmest" | "freePorts"> {
  const joined = station.modules.filter((m) => !m.attachment);
  const fitted: Partial<Record<EquipmentTypeId, number>> = {};
  const modules: Partial<Record<ModuleTypeId, number>> = {};
  const warmest: Partial<Record<ModuleTypeId, number>> = {};
  let freeHardpoints = 0;
  for (const m of joined) {
    for (const e of m.hardpoints) if (e) fitted[e] = (fitted[e] ?? 0) + 1;
    freeHardpoints += hardpointsOf(station, m).filter(hardpointFree).length;
    modules[m.type] = (modules[m.type] ?? 0) + 1;
    warmest[m.type] = warmestOf(station, m.type);
  }
  const long = (Object.keys(EQUIPMENT_TYPES) as EquipmentTypeId[]).filter((e) => ((EQUIPMENT_TYPES[e] as EquipmentType).length ?? 1) > 1);
  const room = Object.fromEntries(long.map((e) => [e, roomForMore(station, e)]));
  return { fitted, freeHardpoints, room, modules, warmest, freePorts: freeDockingPorts(station) };
}

/**
 * A sponsor in a campaign's cast (#145): its kind, tier and leaning. A
 * company's full name puts its trade between its first and last words.
 */
export interface Sponsor extends Leaning {
  kind: SponsorKind;
  tier: SponsorTier;
  first: string;
  last: string;
}

/** A sponsor's name, with a company's trade. */
export const sponsorName = (s: Pick<Sponsor, "first" | "last">, trade?: string) => [s.first, trade, s.last].filter((w) => w).join(" ");

const WORKS: ContractWork[] = ["service", "build", "host", "experiment"];
/** What a leaning rewards follows the work a sponsor offers most. */
const REWARDS: Record<ContractWork, LeaningReward> = { service: "reliability", build: "speed", host: "reliability", experiment: "quality" };

/**
 * A campaign's cast of sponsors: six of each kind (three Local, two
 * National, one Flagship), each with a leaning, drawn from its seed, the same
 * every time.
 */
export function sponsorsFor(seed: number): readonly Sponsor[] {
  const known = casts.get(seed);
  if (known) return known;
  const cast = castFor(seed);
  // Kept per seed: the cast is looked up every tick once the blocs run (#182).
  if (casts.size >= 8) casts.delete(casts.keys().next().value as number);
  casts.set(seed, cast);
  return cast;
}

const casts = new Map<number, readonly Sponsor[]>();

function castFor(seed: number): readonly Sponsor[] {
  const { draw } = randomStream((seed ^ 0x5bd1e995) >>> 0);
  const pick = <T>(list: readonly T[]) => list[Math.floor(draw() * list.length)] as T;
  const cast: Sponsor[] = [];
  for (const kind of Object.keys(SPONSOR_WORDS) as SponsorKind[]) {
    const words = SPONSOR_WORDS[kind];
    const pool = [...words.first];
    for (const tier of KIND_TIERS[kind] ?? CAST_TIERS) {
      if (pool.length === 0) break;
      const [first] = pool.splice(Math.floor(draw() * pool.length), 1);
      const works = [...WORKS];
      const main = works.splice(Math.floor(draw() * works.length), 1)[0] as ContractWork;
      const second = works[Math.floor(draw() * works.length)] as ContractWork;
      cast.push(Object.freeze({ kind, tier, first: first as string, last: pick(words.last[tier]), works: [main, second], rewards: REWARDS[main] }));
    }
  }
  return Object.freeze(cast);
}

/**
 * Whether the game could have named this sponsor in a campaign of this seed
 * (#189): one of its cast, a story sponsor, or the sponsor of a hand-made
 * contract or programme. A save naming anyone else is refused.
 */
export function knownSponsor(seed: number, name: string): boolean {
  return HAND_MADE_SPONSORS.has(name) || sponsorByName(sponsorsFor(seed), name) !== undefined;
}

const HAND_MADE_SPONSORS = new Set<string>([
  ...Object.keys(STORY_SPONSORS),
  ...CONTRACTS.map((k) => k.sponsor),
  ...Object.values(PROGRAMMES).map((p) => p.sponsor),
]);

/** Whether public interest has opened a sponsor tier. */
export const tierOpen = (tier: SponsorTier, publicInterest: number) => publicInterest >= SPONSOR_TIERS[tier].publicInterest;

/**
 * A sponsor by name: a story contract's, or one of the cast (a company by its
 * first word, whatever its trade). Undefined for a name neither knows.
 */
export function sponsorByName(cast: readonly Sponsor[], name: string): ({ tier: SponsorTier } & Leaning) | undefined {
  const story = Object.hasOwn(STORY_SPONSORS, name) ? STORY_SPONSORS[name] : undefined;
  if (story) return story;
  return (
    cast.find((s) => s.kind !== "company" && sponsorName(s) === name) ??
    cast.find((s) => s.kind === "company" && name.startsWith(`${s.first} `) && (s.last === "" ? name.split(" ").length === 2 : name.endsWith(` ${s.last}`)))
  );
}

/** Whether a contract's work can earn what a leaning rewards: finishing early, an experiment's quality, or holds never lapsing. */
function earns(rewards: LeaningReward, work: ContractWork, holds: Hold[], goals: Goal[]): boolean {
  if (rewards === "quality") return work === "experiment";
  if (rewards === "speed") return work === "build" || work === "experiment" || (goals.length > 0 && holds.length === 0);
  return holds.length > 0 && work !== "build";
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step;
const halfMillion = (n: number) => Math.max(0.5, roundTo(n, 0.5));

/** What sizing a demand has to go on: the station, how far beyond it to step, and the draws. */
interface SizeContext {
  cap: Capability;
  step: number;
  draw: () => number;
  between: (range: [number, number]) => number;
  orbits: number;
  /** A Flagship sponsor's: research with a narrower band and a higher pass mark (#146). */
  flagship: boolean;
}

/** A demand sized for the station: what it adds to the contract, how hard it is, and whether it's met already. */
interface Sized {
  hold?: Hold;
  /** More holds, for a demand that brings several (a payload's). */
  holds?: Hold[];
  /** A Host contract's visitors or payload; the stay is filled in from its length. */
  host?: DistributiveOmit<HostTerms, "stay">;
  goal?: Goal;
  experiment?: Contract["experiment"];
  blanks: Record<string, string>;
  difficulty: number;
  met: boolean;
}

type DemandOf<K extends Demand["kind"]> = Extract<Demand, { kind: K }>;
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
const moduleWord = (type: ModuleTypeId) => MODULE_TYPES[type].name.toLowerCase().replace(/ module$/, "");

/** How each kind of demand is sized from the station: at, or a step beyond, what it meets. */
const SIZE: { [K in Demand["kind"]]: (demand: DemandOf<K>, x: SizeContext) => Sized } = {
  crew: (_, { cap, step }) => {
    const n = Math.min(8, Math.ceil((Math.max(2, cap.crew) + 2 * step) / 2) * 2);
    return { hold: { kind: "crew", atLeast: n }, blanks: { crew: String(n) }, difficulty: Math.max(0, n - cap.crew) / 2, met: cap.crew >= n };
  },
  racks: (_, { cap, step }) => {
    const n = Math.min(8, Math.max(2, Math.ceil((cap.racks + 2 * step) / 2) * 2));
    return { hold: { kind: "racks", atLeast: n }, blanks: { racks: String(n) }, difficulty: Math.max(0, n - cap.racks) / 2 + 1, met: false };
  },
  coolerThan: (_, { cap, step }) => {
    const celsius = Math.min(27, Math.max(COLDEST_TARGET, Math.ceil(cap.hottest) + 2 - 2 * step));
    const met = cap.hottest < celsius - 0.5;
    return {
      hold: { kind: "coolerThan", celsius },
      blanks: { celsius: String(celsius) },
      difficulty: met ? 0.5 : 1 + Math.max(0, Math.ceil(cap.hottest) - celsius) / 2,
      met,
    };
  },
  downlinked: (_, { cap, step, orbits }) => {
    const gb = Math.max(5, roundTo(cap.downlinkPerOrbit * orbits * (0.3 + 0.3 * step), 5));
    return { goal: { kind: "downlinked", atLeast: gb }, blanks: { gb: String(gb) }, difficulty: 1 + step, met: false };
  },
  fitted: (demand, { cap, step }) => {
    // What it has, and one or two more where it has free hardpoints; at least one.
    const have = cap.fitted?.[demand.equipment] ?? 0;
    const n = Math.max(1, have + Math.min(spotsFor(cap, demand.equipment), 1 + step));
    const name = EQUIPMENT_TYPES[demand.equipment].name.toLowerCase();
    return {
      hold: { kind: "fitted", equipment: demand.equipment, atLeast: n },
      blanks: { count: String(n), equipment: n === 1 ? name : `${name}s` },
      difficulty: Math.max(0, n - have) + 0.5,
      met: have >= n,
    };
  },
  online: (demand, { cap, draw }) => {
    const module = oneOf(demand.modules, cap, draw);
    const has = (cap.modules?.[module] ?? 0) > 0;
    return { hold: { kind: "online", module }, blanks: { module: moduleWord(module) }, difficulty: has ? 0.5 : 2, met: has };
  },
  portsFree: (_, { cap, step }) => {
    const free = cap.freePorts ?? 0;
    const n = Math.max(1, Math.min(Math.max(1, free), 1 + step));
    // Ports kept free can't take cargo ships.
    return {
      hold: { kind: "portsFree", atLeast: n },
      blanks: { ports: n === 1 ? "1 docking port" : `${n} docking ports` },
      difficulty: 1 + Math.max(0, n - free),
      met: free >= n,
    };
  },
  spareDownlink: (_, { cap, step }) => {
    // One antenna's worth, or two: what it has spare, or a step more (it can order an antenna).
    const one = (EQUIPMENT_TYPES.antenna as EquipmentType).downlinkPerHour ?? 3;
    const spare = cap.spareDownlink ?? 0;
    const n = Math.min(2 * one, Math.max(one, Math.floor(spare / one) * one + (step > 0 ? one : 0)));
    return { hold: { kind: "spareDownlink", atLeast: n }, blanks: { rate: String(n) }, difficulty: 1 + Math.max(0, n - spare) / one, met: spare >= n };
  },
  moduleCooler: (demand, { cap, step, draw }) => {
    const module = oneOf(demand.modules, cap, draw);
    const warm = cap.warmest?.[module] ?? NOMINAL_TEMPERATURE;
    const celsius = Math.min(26, Math.max(COLDEST_TARGET, Math.ceil(warm) + 1 - 2 * step));
    const met = warm < celsius - 0.5 && (cap.modules?.[module] ?? 0) > 0;
    return {
      hold: { kind: "moduleCooler", module, celsius },
      blanks: { module: moduleWord(module), celsius: String(celsius) },
      difficulty: met ? 0.5 : 1 + Math.max(0, Math.ceil(warm) - celsius) / 2,
      met,
    };
  },
  payload: (demand, { cap, step }) => {
    // Powered at a free port; kept cool a step below the set point's room, and linked to an antenna.
    const celsius = Math.max(COLDEST_TARGET, 26 - 2 * step);
    const ports = (cap.freePorts ?? 0) >= 1;
    return {
      holds: [
        ...(demand.cooler ? [{ kind: "payloadCooler" as const, celsius }] : []),
        { kind: "payloadPowered" },
        ...(demand.linked ? [{ kind: "payloadLinked" as const }] : []),
      ],
      host: demand.demanding ? { kind: "payload", module: "large-payload" } : { kind: "payload" },
      blanks: { celsius: String(celsius) },
      difficulty: 1 + (ports ? 0 : 1.5) + (demand.cooler ? 1 + step : 0) + (demand.linked ? (cap.antenna ? 0.5 : 1.5) : 0) + (demand.demanding ? 2 : 0),
      met: false,
    };
  },
  visitors: (demand, { cap, step, draw }) => {
    // As many as spare beds allow, or a step more; at least 1, at most a spacecraft's 4 seats.
    // Tourists (#257, R33): 4 to 8, in a ship that docks at a Spaceport.
    const spare = cap.spareBeds ?? 0;
    const n = demand.tourists ? Math.min(TOURISM.most, Math.max(TOURISM.fewest, spare + step)) : Math.min(4, Math.max(1, spare + step));
    const wish = draw() < 0.5 ? demand.wishes[Math.floor(draw() * demand.wishes.length)] : undefined;
    return {
      hold: { kind: "housed" },
      host: { kind: "visitors", visitors: n, ...(wish ? { wish } : {}), ...(demand.tourists ? { tourism: true as const } : {}) },
      blanks: { visitors: n === 1 ? "1 visitor" : `${n} visitors` },
      difficulty: 1 + 1.5 * Math.max(0, n - spare) + ((cap.freePorts ?? 0) >= 1 ? 0 : 1.5),
      met: false,
    };
  },
  experiment: (demand, { step, between, flagship }) => {
    const hours = between(demand.rackHours);
    const drawn = between(demand.bandWidth);
    const width = flagship ? FLAGSHIP_EXPERIMENT.bandWidth : drawn;
    const min = NOMINAL_TEMPERATURE - Math.floor(width / 2);
    return {
      experiment: { rackHours: hours, minC: min, maxC: min + width, dataGB: between(demand.dataGB), ...(flagship ? { pass: FLAGSHIP_EXPERIMENT.pass } : {}) },
      blanks: { hours: String(hours), min: String(min), max: String(min + width) },
      difficulty: Math.max(0, (hours - 3) / 3) + Math.max(0, (5 - width) / 2) + step,
      met: false,
    };
  },
};

/**
 * A contract's money scaled by `factor`, every amount with it (#222): its reward, its penalty, its leaning bonus
 * and its complication's pay. Work the station already meets keeps the $5M cap.
 */
function scaledPay(contract: Contract, factor: number, alreadyMet: boolean, penaltyShare: number): Contract {
  const times = (m: number) => halfMillion(m * factor);
  const money = alreadyMet ? Math.min(times(contract.reward.money), 5) : times(contract.reward.money);
  const share = contract.reward.money > 0 ? money / contract.reward.money : factor;
  const by = (m: number) => halfMillion(m * share);
  return {
    ...contract,
    reward: { ...contract.reward, money },
    penalty: { ...contract.penalty, money: contract.kind === "research" ? contract.penalty.money : halfMillion(money * penaltyShare) },
    ...(contract.bonus ? { bonus: { ...contract.bonus, money: by(contract.bonus.money) } } : {}),
    ...(contract.complication ? { complication: { ...contract.complication, reward: { ...contract.complication.reward, money: by(contract.complication.reward.money) } } } : {}),
  };
}

/**
 * Fills a template in for the station. `draw` gives numbers in [0, 1) from the
 * campaign's seeded generator; `serial` makes the contract's id unique.
 */
export function generateContract(template: ContractTemplate, cap: Capability, cast: readonly Sponsor[], draw: () => number, serial: number, pay = 1): Contract {
  const between = ([lo, hi]: [number, number]) => lo + Math.floor(draw() * (hi - lo + 1));
  const orbits = between(template.orbits);
  const blanks: Record<string, string> = { orbits: String(orbits) };
  const holds: Hold[] = [];
  const goals: Goal[] = [];
  let experiment: Contract["experiment"];
  let host: Sized["host"];
  let difficulty = 0;
  let alreadyMet = true;
  // A Build contract always asks for something the station doesn't have yet.
  const least = template.work === "build" ? 1 : 0;
  // The sponsor first: one of the template's kind, from a tier public
  // interest has opened, most often one leaning to this kind of work. Its
  // tier and standing with it shape what it asks and pays.
  const pool = cast.filter((s) => s.kind === template.sponsor && tierOpen(s.tier, cap.publicInterest ?? 0));
  const weights = pool.map((s) => (s.works.includes(template.work) ? 3 : 1));
  let at = draw() * weights.reduce((a, b) => a + b, 0);
  const chosen = pool.find((_, i) => (at -= weights[i] ?? 0) < 0) ?? pool[pool.length - 1];
  const tier = chosen?.tier ?? "local";
  const sponsor = chosen ? sponsorName(chosen, template.trade) : "Independent";
  const level = Math.min(STANDING.levels.length - 1, Math.max(0, cap.standing?.[sponsor] ?? 0));
  const scale = SPONSOR_TIERS[tier];

  for (const demand of template.demands) {
    // A step beyond what it meets, half the time; more often for a trusted
    // sponsor, and a favoured one may ask two.
    // A bigger tier asks more, more often.
    const step = Math.max(least, draw() >= 1 - (STANDING.stepChance[level] ?? 0.5) - scale.extraStep ? (level >= 2 && draw() >= 0.5 ? 2 : 1) : 0);
    const sized = (SIZE[demand.kind] as (d: Demand, x: SizeContext) => Sized)(demand, { cap, step, draw, between, orbits, flagship: tier === "flagship" });
    if (sized.hold) holds.push(sized.hold);
    if (sized.holds) holds.push(...sized.holds);
    if (sized.host) host = sized.host;
    if (sized.goal) goals.push(sized.goal);
    if (sized.experiment) experiment = sized.experiment;
    Object.assign(blanks, sized.blanks);
    difficulty += sized.difficulty;
    alreadyMet &&= sized.met;
  }

  const fill = (text: string) => text.replace(/\{(\w+)\}/g, (_, key: string) => blanks[key] ?? `{${key}}`);
  const title = template.titles[Math.floor(draw() * template.titles.length)] as string;
  const brief = fill(template.briefs[Math.floor(draw() * template.briefs.length)] as string);
  const r = template.reward;
  let money = halfMillion((r.base + r.perDifficulty * difficulty + r.perOrbit * orbits) * (1 + STANDING.rewardPerLevel * level) * scale.pay);
  // A contract the station already meets pays little.
  if (alreadyMet) money = Math.min(money, 5);
  const publicInterest =
    template.kind === "research" ? Math.round((r.publicInterest + difficulty) * (1 + STANDING.rewardPerLevel * level) * scale.pay) : r.publicInterest;
  // Some commercial work offers a choice of reward: its money, public interest, or money off an unlock.
  let rewardChoices: RewardChoice[] | undefined;
  if (template.kind === "commercial" && draw() < BOARD.rewardChoiceShare) {
    rewardChoices = [{ kind: "money", money }, { kind: "interest", publicInterest: Math.max(1, Math.round(money / 2)) }];
    const unlock = cap.unlocks[Math.floor(draw() * cap.unlocks.length)];
    if (unlock) rewardChoices.push({ kind: "discount", unlock, money: halfMillion(Math.min(UNLOCKS[unlock].price, money * 1.5)) });
    // And one in kind, where it makes sense (#148): supplies; a launch credit on bigger pay; a crew member with a bed spare.
    const inKind: RewardChoice[] = [
      // ...but no supplies from chapter 6, where they'd set the self-sufficient run back (#242).
      ...((cap.chapter ?? 1) < 6 ? [{ kind: "supplies" as const, ...REWARDS_IN_KIND.supplies }] : []),
      ...(money >= REWARDS_IN_KIND.minMoneyForLaunch ? [{ kind: "launch" as const, credit: REWARDS_IN_KIND.launchCredit }] : []),
      ...((cap.spareBeds ?? 0) >= 1 ? [{ kind: "crew" as const }] : []),
    ];
    // In chapter 6, small pay with no bed spare leaves nothing in kind to offer.
    if (inKind.length > 0) rewardChoices.push(inKind[Math.floor(draw() * inKind.length)] as RewardChoice);
  }
  // A demanding payload from a trusted National or Flagship sponsor may be kept as a Prototype (#148).
  if (host?.kind === "payload" && host.module === "large-payload" && tier !== "local" && level >= 1) {
    const prototypes = (Object.keys(EQUIPMENT_TYPES) as EquipmentTypeId[]).filter((e) => (EQUIPMENT_TYPES[e] as EquipmentType).prototype);
    const equipment = prototypes[Math.floor(draw() * prototypes.length)] as EquipmentTypeId;
    rewardChoices = [{ kind: "money", money }, { kind: "prototype", equipment, money }];
  }
  // About a third carry a complication, partway through.
  let complication: Complication | undefined;
  if (template.complications.length > 0 && draw() < BOARD.complicationShare) {
    const pick = template.complications[Math.floor(draw() * template.complications.length)] as ComplicationTemplate;
    complication = complicate(pick, { orbits, holds, goals, experiment, money, publicInterest, kind: template.kind }, cap, draw);
  }
  // Its sponsor's leaning, where this work can earn it, pays a bonus when met.
  const bonus =
    chosen && earns(chosen.rewards, template.work, holds, goals)
      ? {
          for: chosen.rewards,
          money: template.kind === "research" ? 0 : halfMillion(money * LEANING.bonusShare),
          publicInterest: template.kind === "research" ? Math.max(1, Math.round(publicInterest * LEANING.bonusShare)) : 0,
        }
      : undefined;
  // Controversial work is spoken of plainly (#150).
  const voice = template.controversial ? CONTRACTOR_VOICE : SPONSOR_VOICES[tier];
  const pitch = voice.pitches[Math.floor(draw() * voice.pitches.length)] as string;
  const contract: Contract = {
    id: `${template.id}#${serial}`,
    template: template.id,
    kind: template.kind,
    work: template.work,
    tier,
    ...(bonus ? { bonus } : {}),
    pitch,
    sponsor,
    title,
    brief,
    // A Host contract's length is its visitors' or payload's stay, plus time for the sponsor's launch and docking (#147).
    orbits: host ? orbits + HOSTING.slackOrbits : orbits,
    holds,
    goals,
    ...(experiment ? { experiment } : {}),
    ...(host ? { host: { ...host, stay: orbits } as HostTerms } : {}),
    reward: { money, publicInterest },
    ...(rewardChoices ? { rewardChoices } : {}),
    ...(complication ? { complication } : {}),
    penalty:
      template.kind === "research"
        ? { money: 0, publicInterest: Math.max(1, Math.round(publicInterest * template.penaltyShare)) }
        : { money: halfMillion(money * template.penaltyShare), publicInterest: 0 },
  };
  if (template.controversial) {
    // Controversial work (#150): 2 to 3 times the money, and public interest on accepting.
    const [lo, hi] = CONTROVERSIAL.pay;
    const [plo, phi] = CONTROVERSIAL.publicInterest;
    const factor = lo + draw() * (hi - lo);
    const cost = between([plo, phi]);
    const { rewardChoices: _r, ...plain } = contract;
    return { ...scaledPay(plain, factor * pay, alreadyMet, template.penaltyShare), controversial: { publicInterest: cost } };
  }
  if (pay !== 1) {
    const { rewardChoices: _r, ...plain } = contract;
    return scaledPay(plain, pay, alreadyMet, template.penaltyShare);
  }
  return template.retainer ? asRetainer(contract, orbits) : contract;
}

/**
 * A Retainer (#149): its pay spread over the orbits it was sized for, paid each
 * orbit with no end date. Its length is the minimum term and its penalty the
 * fee for ending within it. No reward choice, complication or leaning bonus.
 */
function asRetainer(k: Contract, sizedFor: number): Contract {
  const perOrbit = Math.max(0.5, halfMillion(k.reward.money / sizedFor));
  const { rewardChoices: _r, complication: _c, bonus: _b, ...plain } = k;
  return {
    ...plain,
    orbits: RETAINER.minOrbits,
    retainer: { perOrbit },
    reward: { money: perOrbit, publicInterest: 0 },
    penalty: { money: halfMillion(perOrbit * RETAINER.feeOrbits), publicInterest: 0 },
  };
}

/**
 * A Rush offer (#149): a Service template's contract sized for RUSH.orbits,
 * paying RUSH.pay times as much, with no choice of reward.
 */
export function rushContract(template: ContractTemplate, cap: Capability, cast: readonly Sponsor[], draw: () => number, serial: number): Contract {
  // Paid RUSH.pay times as much, every amount with it (#222), with no choice of reward.
  return { ...generateContract({ ...template, orbits: RUSH.orbits }, cap, cast, draw, serial, RUSH.pay), rush: true };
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
    const tightened = h && tightenHold(h);
    if (!tightened) return undefined;
    change.hold = tightened.hold;
    Object.assign(blanks, tightened.blanks);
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

/** The templates a board may draw from in a chapter, in an orbit type: a Relay contract only in geostationary (#245). */
export const templatesFor = (chapter: number, orbit: OrbitType = "LEO") => CONTRACT_TEMPLATES.filter((t) => t.fromChapter <= chapter && (t.orbit === undefined || t.orbit === orbit));

/** The hand-written starters that open the first board. */
export const starters = (): Contract[] => CONTRACTS.filter((k) => "starter" in k && k.starter);

/** Story contracts: the hand-written ones, offered in their chapter (or any, without one). */
export const storiesFor = (chapter: number): Contract[] => CONTRACTS.filter((k) => !("opens" in k) && (!("fromChapter" in k) || k.fromChapter <= chapter));

/** The hand-written contract that opens a chapter's fresh board, if it has one (#204). */
export const openersFor = (chapter: number): Contract[] => CONTRACTS.filter((k) => "opens" in k && k.opens === chapter);

/**
 * Whether the station has room to do a Build template's work: a step beyond
 * what it meets, never past what it could order. Other templates always fit.
 */
export function buildable(t: ContractTemplate, cap: Capability): boolean {
  if (t.work !== "build") return true;
  return t.demands.every((d) => (d.kind === "crew" ? cap.crew < 8 : d.kind === "fitted" ? spotsFor(cap, d.equipment) > 0 : true));
}

/** Whether a template's contracts need a lab (an experiment). */
export const needsLab = (t: ContractTemplate) => t.demands.some((d) => d.kind === "experiment");

/** A template's or hand-written contract's key, for resting and no repeats on a board. */
export const templateOf = (k: Contract) => k.template ?? k.id;

