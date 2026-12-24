// The campaign: one station grown through chapters, with every part paid for,
// launched and installed. Campaign systems are simulation features the sandbox
// leaves switched off; a station has campaign state, or none.
import { moneyMoved, type MoneyLine } from "./money";
import {
  CAMPAIGN_ECONOMY,
  CAMPAIGN_START,
  CREW,
  LAUNCH_VEHICLES,
  type UnlockId,
  LAUNCH_WINDOWS_AHEAD,
  MODULE_TYPES,
  PUBLIC_INTEREST_EVENTS,
  isSpacecraft,
  type EquipmentTypeId,
  type PublicInterestEvent,
  DIFFICULTIES,
  ORBITS,
  type OrbitType,
  type Difficulty,
} from "./content";
import type { Placement } from "./geometry";
import {
  contractProgress,
  endContract,
  runningLimit,
  judgeContracts,
  type ContractOutcome,
  type ContractProgress,
  type ContractRun,
} from "./contracts";
import { fillBoard, type Offer } from "./board";
import { capabilityOf, sponsorByName, sponsorsFor } from "./generator";
import { afterSteps, expireOffers, type ProgrammeRun } from "./programmes";
import { stepDebris, tidyDamage, type DebrisState, type LastStrike } from "./debris";
import { stepCrossing, type CrossingState } from "./crossing";
import { stepStandDown, type StandDownState } from "./standDown";
import { rolesRun, tidyRoles, type RolesState } from "./roles";
import { ambitionProgress, stepAmbitions, type AmbitionProgress, type LateGameState } from "./ambitions";
import { blocOf, blocsRun } from "./blocs";
import { eraReport, stepEras, type EraReport } from "./eras";
import { afterBreakthroughs, busyWords, stepBreakthroughs, type BreakthroughState } from "./breakthroughs";
import { stepEscalation, type EscalationState } from "./escalation";
import { afterWorld, stepWorld, worldReport, type WorldReport, type WorldState } from "./world";
import { stepWear, type FailureState } from "./wear";
import { stepFires } from "./fire";
import type { AmbitionId, BlocId, Leaning, ProgrammeId, Side, SponsorTier } from "./content";
import { departShips, finishDocking, finishRotations, type Arrival, type Cargo, type CrewDecision, type Delivery } from "./docking";
import { chapterOf, milestoneProgress, stepChapters, type MilestoneProgress } from "./chapters";
import { finishDevelopment, unlockReports, type Development, type UnlockReport } from "./unlocks";
import { jobAssignments, jobReports, stepJobs, type Job, type JobReport } from "./jobs";
import { holdSponsorLaunches, sendHostedHome, sponsorArrivals } from "./hosting";
import { stepScrubs } from "./scrubs";
import { tidyCrew, type CrewMember } from "./crewRecords";
import { stepFatigue } from "./fatigue";
import { stepGreenhouses, type Crop } from "./greenhouse";
import { stepWorkshops } from "./workshop";
import { stepRun } from "./selfSufficient";
import { stepHarvester } from "./harvester";
import { readyMission } from "./mission";
import { arrivingAt, launchReport, launchWindowOrbits, launchWindowsAfter, type LaunchOrder, type LaunchReport } from "./launches";
import { lifeSupportOf } from "./lifeSupport";
import { powerReport, type PowerReport } from "./power";
import { networksOf } from "./networks";
import { stepSpinUp } from "./centrifuge";
import { touristModules } from "./spaceport";
import { bedsOf, crewOf, peopleOf, visitorsOf, createStation, escapeSeatsOf, isOffline, moduleById, newModule, type ModuleId, type PlacedModule, type Station } from "./station";
import { ORBITS_PER_DAY, SECONDS_PER_TICK, TICKS_PER_ORBIT } from "./time";

/** A contract met, by id and kind: chapter milestones count them by kind. */
export interface CompletedContract {
  id: string;
  kind: "commercial" | "research";
}

/** One orbit's income and spending, settled at its end. */
export interface LedgerEntry {
  /** The orbit just finished, counting from 1. */
  orbit: number;
  /** $M received. */
  funding: number;
  /** $M paid to run the station. */
  operatingCost: number;
  /** Points public interest moved over the orbit, fade and events together. */
  publicInterestChange: number;
  /** Where the orbit's money came from and went, adding up to its change in money (#122). Absent in older saves. */
  lines?: MoneyLine[];
}

/** Something that happened, told as news, and what it did to public interest. */
export interface NewsItem {
  tick: number;
  text: string;
  /** Points of public interest it moved (0 for news that moves nothing). */
  change: number;
  /** What a rise would have moved, when high interest shrank it (#203). */
  full?: number;
}

/** What waits on the station to be installed or used. Supplies are in kg. */
export interface CargoHold {
  food: number;
  /** Water not yet in a tank: it tops the tanks up as they empty. */
  water: number;
  /** Spare parts, kg (#156), for patching leaks and repairs; none if absent. */
  spares?: number;
  /** Extinguishers (#165), by the unit, for fighting fires; none if absent. */
  extinguishers?: number;
  /** Ore, kg (#238), from the Harvester, for the Workshop; none if absent. */
  ore?: number;
  /** Pieces of each type of equipment. */
  equipment: Partial<Record<EquipmentTypeId, number>>;
  /** The wear of each worn piece in the hold, by type (#230); the rest of that type are unworn. */
  worn?: Partial<Record<EquipmentTypeId, number[]>>;
}

export interface CampaignState {
  /** The seed the campaign was started from. */
  seed: number;
  /** The seeded generator's current state (see random.ts). */
  random: number;
  /** In $M. Below zero is debt. */
  money: number;
  /** 0 to 100. */
  publicInterest: number;
  /** Public interest when the current orbit began, for the ledger. */
  publicInterestAtOrbitStart: number;
  /** The last few orbits, oldest first. */
  ledger: LedgerEntry[];
  /** Money moved so far this orbit, closed into its ledger entry at the orbit's end (#122). */
  moneyThisOrbit: MoneyLine[];
  cargo: CargoHold;
  /** kg of water aboard (tanks and hold) when the current orbit began. */
  waterAtOrbitStart: number;
  /** kg of water used over the last whole orbit, or null before one has passed. */
  waterUsedLastOrbit: number | null;
  /** Recent news, oldest first. */
  news: NewsItem[];
  /** Launches ordered and in flight, in the order they were booked. */
  launches: LaunchOrder[];
  nextLaunchId: number;
  /** The job queue, in the order crew take jobs. */
  jobs: Job[];
  nextJobId: number;
  /** Offers on the contract board. */
  board: Offer[];
  nextOfferId: number;
  /** Contracts accepted and still running. */
  contracts: ContractRun[];
  nextContractId: number;
  /** Contracts met so far, in order. */
  completed: CompletedContract[];
  /** Contracts met recently, kept off the board until a tick. */
  resting: { contract: string; until: number }[];
  /** Modules and spacecraft that have arrived and wait for a port, in order of arrival. */
  arrivals: Arrival[];
  nextArrivalId: number;
  /** Cargo aboard what is docking, and equipment aboard docked cargo ships until they're unloaded and leave. */
  deliveries: Delivery[];
  /** How recent contracts ended, newest last, for their outcome notices. */
  outcomes: ContractOutcome[];
  nextOutcomeId: number;
  /** Crew spacecraft docked beside an older escape vehicle, waiting for the player: keep it, or send it home. */
  decisions: CrewDecision[];
  nextDecisionId: number;
  /** The chapter being played, from 1. Past the last chapter, play carries on. */
  chapter: number;
  /** When the current chapter began. */
  chapterStartTick: number;
  /** The current chapter's milestones met so far, by index. */
  milestonesMet: number[];
  /** Counts the milestones read. */
  record: { launchesArrived: number; installs: number };
  /** Unlocks being developed, and those finished. */
  developing: Development[];
  developed: UnlockId[];
  /** Money off developing unlocks, won as contract rewards and spent when it's developed. */
  discounts: { unlock: UnlockId; money: number }[];
  /** $M off the next launch's vehicle, won as a contract reward (#148). */
  launchCredit: number;
  /** Crew won as contract rewards, who join the next crew launch (#148). */
  crewJoining: number;
  /** Standing with each sponsor, by name: 0 new, 1 trusted, 2 favoured. Absent is new. */
  standing: Record<string, number>;
  /** Programmes under way, with the step offered or running (#149). */
  programmes: ProgrammeRun[];
  /** Programmes finished or ended, not offered again. */
  programmesEnded: ProgrammeId[];
  /** Flagship sponsors who cooled on the station after controversial work (#150). */
  cooled: string[];
  /** Which side of the station faces forward (#157); none until chapter 3 opens. */
  attitude?: Side;
  /** The tick a change of attitude finishes: no launches or dockings until then. */
  manoeuvreUntil?: number;
  /** The threat budget pacing Debris strikes (#158), once they can come. */
  debris?: DebrisState;
  /** The last debris strike (#272), for drawing its flash. */
  lastStrike?: LastStrike;
  /** The Debris crossing (#160), once forecast. */
  crossing?: CrossingState;
  /** Wear and failures (#164), from chapter 4: their own generator, and services done. */
  failures?: FailureState;
  /** The Launch stand-down (#168), from chapter 4: when it comes, and how far along it is. */
  standDown?: StandDownState;
  /** The Breakthrough programmes (#174), from chapter 5. */
  breakthrough?: BreakthroughState;
  /** World events (#175), from chapter 5: Scrutiny and Disinformation. */
  world?: WorldState;
  /** The Escalation (#176), once the Long run is taken on. */
  escalation?: EscalationState;
  /** The tick public interest last rose to the chapter's held mark, while it stays there (#176). */
  interestHeldSince?: number;
  /** Rival sponsors strained by work for the other bloc (#173): half a Standing level down. Absent is none. */
  strained?: string[];
  /** Crew roles (#172), from chapter 5: how many scientists in all, and whether the player has chosen. */
  roles?: RolesState;
  /** Each crew member's record (#235, ADR 0009), kept in line with the modules' counts. */
  members: CrewMember[];
  nextMemberId: number;
  /** The tick Fatigue began to count (#236): chapter 6's opening. Absent before it. */
  fatigueSince?: number;
  /** Set once the news has explained Fatigue, the first time anyone is fatigued (#236). */
  fatigueNoticed?: boolean;
  /** Each Greenhouse's crop, by module (#237). Absent until one is aboard. */
  crops?: Record<ModuleId, Crop>;
  /** Harvests from Greenhouses so far (#237). Absent before the first. */
  harvests?: number;
  /** The Harvester (#238), once developed: when it next arrives, and its deliveries so far. */
  harvester?: { nextAt: number; delivered: number };
  /** The tick the self-sufficient run's count started, or last went back to zero (#242). Absent before it starts. */
  runSince?: number;
  /** kg of Spare parts Workshops have made so far (#239). Absent before the first. */
  partsMade?: number;
  /** The highest public interest reached (#243), for the campaign's record. Absent in older saves: interest now. */
  peakInterest?: number;
  /** Set when the last chapter is finished (#243): the run's record, and whether the player has carried on in Free play. */
  complete?: CampaignRecord;
  /** Free play's late game (#252), from carrying on: the Ambitions met. */
  late?: LateGameState;
}

/** The record of a finished campaign (#243), shown on Campaign complete and kept as a personal best. */
export interface CampaignRecord {
  /** Orbits from the start to the last milestone. */
  orbits: number;
  difficulty: Station["difficulty"];
  /** Where it flew (#245); absent, from an older save, is low Earth orbit. */
  orbit?: Station["orbit"];
  seed: number;
  /** $M at the end. */
  money: number;
  peakInterest: number;
  /** Contracts completed, of every kind. */
  contracts: number;
  /** The blocs whose Breakthrough programmes were delivered. */
  breakthroughs: BlocId[];
  /** The blocs Favoured at the end. */
  favoured: BlocId[];
  /** True once the player has carried on: the Campaign complete screen is closed for good. */
  freePlay?: true;
  /** The Ambitions met in Free play (#252), each with the orbit it was met in. */
  ambitions?: { id: AmbitionId; orbit: number }[];
  /** Orbits spent in Free play so far (#252). */
  freePlayOrbits?: number;
}

/**
 * A Decision waiting for the player: where a spacecraft docks (by arrival),
 * whether an old crew spacecraft goes home (by crew decision), or whether to take
 * a complication's new terms (by contract).
 */
export interface Decision {
  kind: "dock" | "crew" | "complication";
  id: number;
}

/** Every Decision waiting for the player. A rotation whose vehicle is picked is answered. */
export function waitingDecisions(station: Station): Decision[] {
  const c = station.campaign;
  if (!c) return [];
  return [
    ...c.arrivals.filter((a) => isSpacecraft(a.module)).map((a): Decision => ({ kind: "dock", id: a.id })),
    ...c.decisions.filter((d) => !d.rotation || d.rotation.leaving === null).map((d): Decision => ({ kind: "crew", id: d.id })),
    ...c.contracts.filter((r) => r.complication === "pending").map((r): Decision => ({ kind: "complication", id: r.id })),
  ];
}

export interface CampaignReport {
  seed: number;
  money: number;
  /** Whether purchases and development are allowed: not while in debt. */
  canSpend: boolean;
  publicInterest: number;
  /** What the next orbit's end will pay and cost at the station's current size and public interest, in $M. */
  fundingPerOrbit: number;
  /** Funding's scale on this difficulty (#244): 1 on Standard. */
  fundingScale: number;
  /** Public interest's fade on this difficulty (#244): 1 on Standard. */
  fadeScale: number;
  operatingCostPerOrbit: number;
  ledger: LedgerEntry[];
  news: NewsItem[];
  cargo: CargoHold;
  /** Seats in the docked escape vehicles. */
  seats: number;
  /** Most crew the station can hold: the lower of beds and seats. */
  crewCap: number;
  /** Abandoned: the crew have left in their escape vehicles, and the campaign is over. */
  over: boolean;
  /** Orbits the food in the hold lasts at the current crew, or null with no one aboard. */
  foodOrbitsLeft: number | null;
  /** Orbits the water aboard lasts at the last orbit's rate, or null before an orbit has passed or when none was used. */
  waterOrbitsLeft: number | null;
  /** kg of water aboard: in the tanks and the cargo hold. */
  waterAboard: number;
  /** The launch windows that can be booked now, soonest first (ticks). */
  windows: number[];
  launches: LaunchReport[];
  jobs: JobReport[];
  /** Crew in each module who are on a job this tick, and so not tending racks. */
  crewOnJobs: Record<ModuleId, number>;
  board: Offer[];
  contracts: ContractProgress[];
  completed: CompletedContract[];
  resting: { contract: string; until: number }[];
  /** Most contracts that can run at once (#123). */
  runningLimit: number;
  /** The sponsors met, by standing and then name (#145). */
  sponsors: SponsorReport[];
  arrivals: Arrival[];
  /** Docked and docking cargo ships: what's aboard, how unloading is going, and when they leave. */
  cargoShips: CargoShipReport[];
  /** How recent contracts ended, newest last. */
  outcomes: ContractOutcome[];
  /** Crew decisions waiting for the player, each with the old escape vehicles that could go home. */
  decisions: (CrewDecision & { oldVehicles: ModuleId[] })[];
  /** Every Decision waiting for the player, oldest kind first: the game pauses for these. */
  waiting: Decision[];
  chapter: number;
  /** The current chapter's title, or null past the last chapter. */
  chapterTitle: string | null;
  /** Mission control's briefing for the current chapter. */
  briefing: string[];
  milestones: MilestoneProgress[];
  /** Free play's Ambitions (#252) and how each stands; empty before Free play. */
  ambitions: AmbitionProgress[];
  /** Free play's eras (#253): the one running and the next once announced; null before Free play. */
  eras: EraReport | null;
  unlocks: UnlockReport[];
  /** Standing with each sponsor met or failed so far, by name: 0 new, 1 trusted, 2 favoured. */
  standing: Record<string, number>;
  /** Blocs (#173): each sponsor's bloc, for those met, on the board or running; and the rival sponsors strained. */
  blocs: { of: Record<string, BlocId>; strained: string[] };
  /** The Breakthrough programme under way (#174), and why the other bloc's can't be taken meanwhile. */
  breakthroughBusy: { bloc: BlocId; why: string } | null;
  /** World events (#175): the Scrutiny and Disinformation under way. */
  world: WorldReport;
}

/** A docked or docking cargo ship. */
export interface CargoShipReport {
  moduleId: ModuleId;
  /** Still docking: everything is aboard. */
  docking: boolean;
  /** What's still aboard. */
  cargo: Cargo;
  /** Its unload job's progress, if it's waiting to be unloaded. */
  unloading: { progress: number; duration: number } | null;
  /** The tick it leaves, once it's unloaded. */
  leavesAt: number | null;
}

const { funding, operatingCost, publicInterest: interest } = CAMPAIGN_ECONOMY;

/** Funding an orbit (ADR 0007): a base and a part from public interest, both scaled by the difficulty (#244). */
export const fundingOf = (station: Pick<Station, "difficulty">, publicInterest: number) =>
  DIFFICULTIES[station.difficulty].funding * (funding.base + funding.perPoint * publicInterest);
// A docked spacecraft (escape vehicle, cargo ship) costs nothing to run.
/** Operating cost, split into crew and modules. */
const operatingCostsFor = (station: Station) =>
  operatingCost.enabled
    ? { crew: crewOf(station.modules) * (rolesRun(station) ? operatingCost.perSpecialist : operatingCost.perCrew), modules: station.modules.filter((m) => !isSpacecraft(m.type)).length * operatingCost.perModule }
    : { crew: 0, modules: 0 };
const operatingCostFor = (station: Station) => {
  const costs = operatingCostsFor(station);
  return costs.crew + costs.modules;
};

/** Seats in the escape vehicles among these modules. */
/** Escape seats for crew: a visitors' spacecraft's seats are theirs (#147, #218). */
export const seatsOf = escapeSeatsOf;
/** A sponsor met (#145): its tier, leaning and standing. */
export interface SponsorReport extends Leaning {
  name: string;
  tier: SponsorTier;
  /** 0 new, 1 trusted, 2 favoured. */
  standing: number;
  /** It cooled on the station after controversial work (#150). */
  cooled: boolean;
  /** Its bloc (#173), from chapter 5; null if it's neutral. */
  bloc?: BlocId | null;
  /** Strained by work for the rival bloc: one more costs a level (#173). */
  strained?: boolean;
}

/** The sponsors the station has worked for: highest standing first, then by name. A name the cast doesn't know is Local, with no leaning. */
function sponsorReports(c: CampaignState): SponsorReport[] {
  const cast = sponsorsFor(c.seed);
  return Object.entries(c.standing)
    .map(([name, standing]): SponsorReport => ({ name, standing, cooled: c.cooled.includes(name), bloc: blocOf(c, name), strained: c.strained?.includes(name) ?? false, ...(sponsorByName(cast, name) ?? { tier: "local", works: [], rewards: "reliability" }) }))
    .sort((a, b) => b.standing - a.standing || a.name.localeCompare(b.name));
}

/** In the campaign, crew can never outnumber beds, nor escape seats. */
export const crewCapOf = (modules: PlacedModule[]) => Math.min(bedsOf(modules) - visitorsOf(modules), seatsOf(modules));

/** What the campaign looks like now, or null in the sandbox. */
/** Points of public interest lost this orbit at this level (#171, R12): steeper the higher it is. */
export function interestFade(interest: number, scale = 1): number {
  const { base, pivot, perPointAbove } = CAMPAIGN_ECONOMY.publicInterest.fade;
  return scale * (base + perPointAbove * Math.max(0, interest - pivot));
}

export function campaignOf(station: Station, power?: PowerReport): CampaignReport | null {
  const c = station.campaign;
  if (!c) return null;
  return {
    seed: c.seed,
    money: c.money,
    canSpend: c.money >= 0,
    seats: seatsOf(station.modules),
    crewCap: crewCapOf(station.modules),
    over: station.abandoned,
    publicInterest: c.publicInterest,
    fundingPerOrbit: fundingOf(station, c.publicInterest),
    fundingScale: DIFFICULTIES[station.difficulty].funding,
    fadeScale: DIFFICULTIES[station.difficulty].interestFade,
    operatingCostPerOrbit: operatingCostFor(station),
    ledger: c.ledger,
    news: c.news,
    cargo: c.cargo,
    foodOrbitsLeft: foodPerOrbit(station) > 0 ? c.cargo.food / foodPerOrbit(station) : null,
    waterOrbitsLeft: c.waterUsedLastOrbit && c.waterUsedLastOrbit > 0 ? waterAboard(station) / c.waterUsedLastOrbit : null,
    waterAboard: waterAboard(station),
    windows: launchWindowsAfter(station.tick, LAUNCH_WINDOWS_AHEAD, launchWindowOrbits(station)),
    launches: c.launches.map((l) => launchReport(station, l)),
    jobs: jobReports(station),
    crewOnJobs: jobAssignments(station).busy,
    board: c.board,
    contracts: c.contracts.map((run) => contractProgress(station, run, power ?? powerReport(station, false))),
    completed: c.completed,
    resting: c.resting,
    runningLimit: runningLimit(station),
    sponsors: sponsorReports(c),
    arrivals: c.arrivals,
    outcomes: c.outcomes,
    cargoShips: station.modules
      .filter((m) => m.type === "cargo-ship")
      .map((m) => {
        const delivery = c.deliveries.find((d) => d.moduleId === m.id);
        const job = c.jobs.find((j) => j.kind === "unload" && j.moduleId === m.id);
        return {
          moduleId: m.id,
          docking: m.attachment?.stage === "docking",
          cargo: delivery?.cargo ?? { food: 0, water: 0, equipment: {} },
          unloading: job ? { progress: job.progress, duration: job.duration } : null,
          leavesAt: delivery?.leavesAt ?? null,
        };
      }),
    waiting: waitingDecisions(station),
    decisions: c.decisions.map((d) => ({
      ...d,
      // A visitors' spacecraft is theirs, never the station's to send home (#218).
      oldVehicles: station.modules.filter((m) => m.type === "crew-vehicle" && m.id !== d.newVehicleId && !m.attachment && m.hostFor === undefined).map((m) => m.id),
    })),
    chapter: c.chapter,
    chapterTitle: chapterOf(c.chapter)?.title ?? null,
    // Chapter 1's briefing says what's different about the orbit type (#245).
    briefing: [...(chapterOf(c.chapter)?.briefing ?? []), ...(c.chapter === 1 ? ORBITS[station.orbit].briefing : [])],
    milestones: milestoneProgress(station),
    ambitions: ambitionProgress(station, power ?? powerReport(station, false)),
    eras: eraReport(station),
    unlocks: unlockReports(station),
    standing: c.standing,
    blocs: blocsReport(c),
    breakthroughBusy: c.breakthrough?.running
      ? { bloc: c.breakthrough.running.bloc, why: busyWords(c.breakthrough.running.bloc) }
      : null,
    world: worldReport(c, station.tick),
  };
}

/** Each sponsor's bloc (#173), for those met, on the board or running: empty before chapter 5. */
function blocsReport(c: CampaignState): CampaignReport["blocs"] {
  if (!blocsRun(c)) return { of: {}, strained: [] };
  const names = new Set([...Object.keys(c.standing), ...c.board.map((o) => o.contract.sponsor), ...c.contracts.map((k) => k.contract.sponsor)]);
  const of: Record<string, BlocId> = {};
  for (const name of names) {
    const bloc = blocOf(c, name);
    if (bloc) of[name] = bloc;
  }
  return { of, strained: c.strained ?? [] };
}

// Visitors eat too (#147).
const foodPerOrbit = (station: Station) => (peopleOf(station.modules) * CREW.foodPerDay) / ORBITS_PER_DAY;

/** kg of water in the tanks and the hold. */
const waterAboard = (station: Station) => lifeSupportOf(station).water.stored + (station.campaign?.cargo.water ?? 0);

/** Pours water from the hold into each water network's tanks, as far as they have room. */
function topUpTanks(station: Station, hold: number): { water: Station["water"]; hold: number } {
  const water = { ...station.water };
  for (const network of networksOf(station, "water")) {
    // An offline module's tank isn't refilled (#215).
    const members = network.moduleIds
      .map((id) => moduleById(station, id))
      .filter((m) => MODULE_TYPES[m.type].waterTank > 0 && !isOffline(station, m.id));
    const capacity = members.reduce((sum, m) => sum + MODULE_TYPES[m.type].waterTank, 0);
    const stored = members.reduce((sum, m) => sum + Math.min(water[m.id] ?? MODULE_TYPES[m.type].waterTank, MODULE_TYPES[m.type].waterTank), 0);
    const poured = Math.min(hold, capacity - stored);
    if (poured <= 0) continue;
    hold -= poured;
    for (const m of members) water[m.id] = ((stored + poured) * MODULE_TYPES[m.type].waterTank) / capacity;
  }
  return { water, hold };
}

type Fitted = Placement & { slots?: EquipmentTypeId[]; hardpoints?: (EquipmentTypeId | null)[]; crew?: number };

/**
 * The starting station: the docking hub (1), a truss (2) north with two solar
 * panels and a radiator, a habitat (3) south with the crew, a life support
 * module (4) below that with an oxygen generator / CO2 scrubber, a water
 * recycler and a second radiator, a battery in the hub, and the escape vehicle
 * (5) at the hub's west docking port. The east docking port is left free for
 * the first visiting spacecraft. One radiator leaves the life support module in
 * yellow every eclipse; two keep everything at 21 °C.
 */
const STARTING_LAYOUT: Fitted[] = [
  { type: "docking-hub", position: { x: 0, y: 0 }, rotation: 0, slots: ["battery"] },
  { type: "truss", position: { x: 0, y: -3 }, rotation: 0, hardpoints: ["solar-panel", "solar-panel", null, "radiator"] },
  { type: "habitat", position: { x: 0, y: 1 }, rotation: 0, crew: CAMPAIGN_START.crew },
  { type: "life-support", position: { x: 1, y: 4 }, rotation: 0, slots: ["oxygen-generator", "water-recycler"], hardpoints: [null, "radiator"] },
  { type: "crew-vehicle", position: { x: -1, y: 0 }, rotation: 0 },
];

/** A new campaign in low Earth orbit, on Standard unless chosen (#244). The same seed and difficulty always give the same campaign. */
export function createCampaign(seed: number, difficulty: Difficulty = "standard", orbit: OrbitType = "LEO"): Station {
  const modules: PlacedModule[] = STARTING_LAYOUT.map((part, i) => {
    const module = newModule(i + 1, part);
    (part.slots ?? []).forEach((e, s) => (module.slots[s] = e));
    (part.hardpoints ?? []).forEach((e, h) => (module.hardpoints[h] = e));
    module.crew = part.crew ?? 0;
    return module;
  });
  const random = seed >>> 0;
  const station: Station = {
    ...createStation(),
    difficulty,
    mission: readyMission(random),
    orbit,
    modules,
    nextModuleId: modules.length + 1,
    campaign: {
      seed: random,
      money: CAMPAIGN_START.money * ORBITS[orbit].startingMoney,
      publicInterest: interest.start,
      publicInterestAtOrbitStart: interest.start,
      ledger: [],
      moneyThisOrbit: [],
      news: [],
      cargo: { ...CAMPAIGN_START.cargo, equipment: {} },
      waterAtOrbitStart: 0,
      waterUsedLastOrbit: null,
      launches: [],
      nextLaunchId: 1,
      jobs: [],
      nextJobId: 1,
      // The first board is drawn below, once the station is there to size it.
      board: [],
      nextOfferId: 1,
      random,
      contracts: [],
      nextContractId: 1,
      completed: [],
      resting: [],
      arrivals: [],
      nextArrivalId: 1,
      deliveries: [],
      outcomes: [],
      nextOutcomeId: 1,
      decisions: [],
      nextDecisionId: 1,
      chapter: 1,
      chapterStartTick: 0,
      milestonesMet: [],
      record: { launchesArrived: 0, installs: 0 },
      developing: [],
      developed: [],
      discounts: [],
      launchCredit: 0,
      crewJoining: 0,
      standing: {},
      programmes: [],
      programmesEnded: [],
      cooled: [],
      members: [],
      nextMemberId: 1,
    },
  };
  const drawn = fillBoard(station, "first");
  return tidyCrew({ ...station, campaign: { ...(station.campaign as CampaignState), ...drawn, waterAtOrbitStart: waterAboard(station) } });
}

const clampInterest = (points: number) => Math.min(interest.max, Math.max(0, points));

/** What every stage of the campaign's tick can see: the tick's start and end, and the power then. */
interface TickContext {
  /** The station as the tick began. */
  before: Station;
  /** The station once its own systems had run this tick, before the campaign's stages. */
  after: Station;
  power: PowerReport;
}

/** One stage of the campaign's tick: the station in, the station out, its campaign updated. */
type Stage = (station: Station, tick: TickContext) => Station;

const campaignOfStation = (station: Station) => station.campaign as CampaignState;
const withCampaign = (station: Station, changes: Partial<CampaignState>): Station => ({ ...station, campaign: { ...campaignOfStation(station), ...changes } });
const withNewsAt = (station: Station, texts: string[]): Station =>
  texts.length === 0 ? station : withCampaign(station, { news: [...campaignOfStation(station).news, ...texts.map((text) => ({ tick: station.tick, text, change: 0 }))] });

/** Modules that went offline this tick, and crew evacuated from them, cost public interest, with news. */
const events: Stage = (station, { before, after }) => {
  const c = campaignOfStation(station);
  let publicInterest = c.publicInterest;
  const news = [...c.news];
  const happen = (event: PublicInterestEvent, moduleId: ModuleId) => {
    const type = before.modules.find((m) => m.id === moduleId)?.type;
    const { change, text } = PUBLIC_INTEREST_EVENTS[event];
    const moved = clampInterest(publicInterest + change) - publicInterest;
    publicInterest += moved;
    news.push({ tick: after.tick, text: text.replace("{module}", type ? MODULE_TYPES[type].name.toLowerCase() : "module"), change: moved });
  };
  for (const id of after.offline) {
    if (before.offline.includes(id)) continue;
    happen("module-offline", id);
    if ((before.modules.find((m) => m.id === id)?.crew ?? 0) > 0) happen("crew-evacuated", id);
  }
  // Tourists caught in it (#257, R33): their ship, its Spaceport, or a module joined to that, newly offline. Once per ship.
  const newly = after.offline.filter((id) => !before.offline.includes(id));
  if (newly.length > 0) {
    for (const { ids } of touristModules(before)) {
      const hit = newly.find((id) => ids.has(id));
      if (hit !== undefined) happen("tourists-evacuated", hit);
    }
  }
  return withCampaign(station, { publicInterest, news });
};

/** Contracts: a complication that comes is news; those that ended pay or cost, through one module. */
const contracts: Stage = (station, { before, after, power }) => {
  const judged = judgeContracts(before, power);
  const c = campaignOfStation(withNewsAt(station, judged.complicated.map((r) => `${r.contract.sponsor} asks to change “${r.contract.title}”: ${r.contract.complication?.text ?? ""}`)));
  let ending: CampaignState = { ...c, contracts: judged.running, resting: c.resting.filter((r) => r.until > after.tick) };
  // A retainer's pay for the orbit (#149), as a contract payout.
  for (const p of judged.paid) ending = moneyMoved(ending, { source: "payout", amount: p.money, title: p.title });
  for (const end of judged.ended) ending = endContract(ending, end, after.tick);
  // Host contracts' visitors and payloads go home when they end (#147); a programme's step brings the next, or ends it (#149).
  const hosts = judged.ended.flatMap((e) => (e.contract.host && e.runId !== undefined ? [e.runId] : []));
  const ended = sendHostedHome({ ...station, campaign: ending }, hosts);
  const stepped = judged.ended.some((e) => e.contract.programme) ? afterSteps(ended, judged.ended, capabilityOf(ended)) : ended;
  // A Breakthrough programme's step brings the next, a Breakthrough, or a rest (#174).
  const programmes = judged.ended.some((e) => e.contract.breakthrough) ? afterBreakthroughs(stepped, judged.ended) : stepped;
  // A research result cuts Disinformation short (#175).
  return afterWorld(programmes, judged.ended);
};

/** One new offer every orbit, the oldest untaken dropping off a full board (#123). */
const board: Stage = (before, { after }) => {
  // Rush offers and a programme's waiting step run out (#149).
  const station = expireOffers(before);
  return after.tick % TICKS_PER_ORBIT === 0 ? withCampaign(station, fillBoard(station, "orbit")) : station;
};

/**
 * Launches arriving wait in the dock queue, their cargo aboard: a crew launch
 * as a crew spacecraft, a module on its carrier, and any other cargo as a cargo ship.
 */
const arrivals: Stage = (before, { after }) => {
  // Host contracts' visitors and payloads, on their sponsors' launches (#147).
  const sponsored = sponsorArrivals(before);
  const station = withNewsAt(sponsored.station, sponsored.news);
  const c = campaignOfStation(station);
  const arriving = arrivingAt(c.launches, after.tick);
  if (arriving.length === 0) return station;
  let { arrivals: queue, nextArrivalId } = c;
  const news: string[] = [];
  let crewJoining = c.crewJoining;
  for (const launch of arriving) {
    const { food, water, spares, extinguishers, equipment } = launch.manifest;
    const cargo: Cargo = { food, water, ...(spares ? { spares } : {}), ...(extinguishers ? { extinguishers } : {}), equipment: { ...equipment } };
    const module = launch.manifest.crew ? "crew-vehicle" : (launch.manifest.module ?? "cargo-ship");
    // Crew won as a reward ride along on a crew launch, in its spare seats (#148); never on a rotation, which
    // swaps crew one for one (#218).
    const joining = launch.manifest.crew && !launch.manifest.rotation ? Math.min(crewJoining, LAUNCH_VEHICLES[launch.vehicle].seats - launch.manifest.crew) : 0;
    crewJoining -= joining;
    const crew = (launch.manifest.crew ?? 0) + joining;
    const scientists = launch.manifest.scientists ?? 0;
    queue = [...queue, { id: nextArrivalId, module, ...(crew ? { crew } : {}), ...(scientists ? { scientists } : {}), ...(launch.manifest.rotation ? { rotation: true } : {}), cargo }];
    nextArrivalId += 1;
    const n = crew;
    news.push(
      n
        ? `${n} new crew member${n === 1 ? " has" : "s have"} arrived. Choose a docking port for their escape vehicle.`
        : module === "cargo-ship"
          ? `A cargo ship has arrived from the ${LAUNCH_VEHICLES[launch.vehicle].name.toLowerCase()}. Choose a docking port for it.`
          : `A ${MODULE_TYPES[module].name.toLowerCase()} has arrived. Choose a port for it to dock at.`,
    );
  }
  return withNewsAt(
    withCampaign(station, {
      arrivals: queue,
      nextArrivalId,
      crewJoining,
      launches: c.launches.filter((l) => !arriving.includes(l)),
      record: { ...c.record, launchesArrived: c.record.launchesArrived + arriving.length },
    }),
    news,
  );
};

/** What has finished docking unloads its supplies into the hold; handovers finish; unloaded cargo ships leave. */
const docking: Stage = (station) => {
  const docked = finishDocking(station);
  const handedOver = finishRotations(docked.station);
  const departed = departShips(handedOver.station);
  // Water delivered isn't water used.
  const waterAtOrbitStart = campaignOfStation(station).waterAtOrbitStart + docked.water;
  return withNewsAt(withCampaign(departed.station, { waterAtOrbitStart }), [...docked.news, ...handedOver.news, ...departed.news]);
};

/** Crew eat from the hold, and the hold tops up the tanks. */
const supplies: Stage = (station, { before }) => {
  const hold = campaignOfStation(station).cargo;
  const eaten = Math.min(hold.food, (peopleOf(before.modules) * CREW.foodPerDay * SECONDS_PER_TICK) / 86_400);
  const poured = topUpTanks(station, hold.water);
  return withCampaign({ ...station, water: poured.water }, { cargo: { ...hold, food: hold.food - eaten, water: poured.hold } });
};

/** At each orbit's end: water used, funding, operating cost (for the station as its systems left it), fade, and the ledger. */
const orbitEnd: Stage = (station, { after }) => {
  if (after.tick % TICKS_PER_ORBIT !== 0) return station;
  const c = campaignOfStation(station);
  const aboard = waterAboard(station);
  const paid = fundingOf(station, c.publicInterest);
  const base = DIFFICULTIES[station.difficulty].funding * funding.base;
  const costs = operatingCostsFor(after);
  const cost = costs.crew + costs.modules;
  const publicInterest = clampInterest(c.publicInterest - interestFade(c.publicInterest, DIFFICULTIES[station.difficulty].interestFade));
  // Funding always has its line, with its base and its part from public interest; then what it cost to run.
  let closing = moneyMoved(c, { source: "funding", amount: paid, base, fromInterest: paid - base, interest: c.publicInterest });
  closing = moneyMoved(closing, { source: "crew", amount: -costs.crew });
  closing = moneyMoved(closing, { source: "modules", amount: -costs.modules });
  return withCampaign(station, {
    waterUsedLastOrbit: c.waterAtOrbitStart - aboard,
    waterAtOrbitStart: aboard,
    publicInterest,
    money: closing.money,
    ledger: [
      ...c.ledger,
      {
        orbit: after.tick / TICKS_PER_ORBIT,
        funding: paid,
        operatingCost: cost,
        publicInterestChange: publicInterest - c.publicInterestAtOrbitStart,
        lines: closing.moneyThisOrbit,
      },
    ].slice(-CAMPAIGN_ECONOMY.ledgerOrbits),
    moneyThisOrbit: [],
    publicInterestAtOrbitStart: publicInterest,
  });
};

/** Unlocks that have finished development. */
const development: Stage = (station, { after }) => {
  const done = finishDevelopment(after);
  return withNewsAt(withCampaign(station, { developing: done.developing, developed: done.developed }), done.news);
};

/** Crew work through the job queue; news is trimmed to what's kept. */
const jobs: Stage = (station, { before }) => stepJobs(before, withCampaign(station, { news: campaignOfStation(station).news.slice(-CAMPAIGN_ECONOMY.newsKept) }));

/** A chapter whose milestones are all met finishes, and the next begins. */
const chapters: Stage = (station) => stepChapters(station);

/** Debris strikes, paced by the threat budget (#158); damage on removed equipment is forgotten. */
const debris: Stage = (station) => stepDebris(stepCrossing(tidyDamage(station)));

/** Wear and failures (#164), from chapter 4. */
const wear: Stage = (station, { power }) => stepWear(station, power);

/** Fires grow and spread (#165). */
const fire: Stage = (station) => stepFires(station);

/** The Launch stand-down (#168): a launch fails, and every launch is grounded for a while. */
const standDown: Stage = (station) => stepStandDown(station);

/** Sponsors' launches on the ground wait out what holds launches (#314): after the stand-down and the eras. */
const sponsorHolds: Stage = (station) => {
  const held = holdSponsorLaunches(station);
  return withNewsAt(held.station, held.news);
};

/** Crew roles (#172): scientists stay where crew are, however the crew moved. */
const roles: Stage = (station) => tidyRoles(station);
/** Crew records follow the counts (#235): last, once everything that moves crew has. */
const crew: Stage = (station) => tidyCrew(station);
/** Fatigue's first news (#236), once the records are in line. */
const fatigue: Stage = (station, { power }) => stepFatigue(station, power);
/** Greenhouses grow, harvest into the hold or lose their crop (#237), after the crew have eaten. */
const greenhouses: Stage = (station, { power }) => stepGreenhouses(station, power);
/** The Harvester's schedule (#238): it arrives, or gives up waiting for a port. */
const harvester: Stage = (station) => stepHarvester(station);
/** Workshops turn ore into Spare parts (#239), after the Harvester has unloaded and before jobs take parts. */
const workshops: Stage = (station, { power }) => stepWorkshops(station, power);
/** A Centrifuge ring that has spun up (#255) is ready: its beds count. */
const spin: Stage = (station) => stepSpinUp(station);

/** The campaign's tick, stage by stage, always in this order (ADR 0002). */
/** Each bloc's Breakthrough programme stays on the board (#174). */
const breakthroughs: Stage = (station) => stepBreakthroughs(station);

/** World events (#175): Scrutiny and Disinformation begin, cost interest and end. */
const world: Stage = (station, { power }) => stepWorld(station, power);

/** The Escalation (#176): a bloc's vehicles grounded for a while. */
const escalation: Stage = (station) => stepEscalation(station);
/** Launches reaching their window may be scrubbed to the next one (#234). */
const scrubs: Stage = (station) => stepScrubs(station);
/** The self-sufficient run starts, or a supplies launch lifting off now (not scrubbed) resets it (#242). */
const run: Stage = (station) => stepRun(station);

/** Free play's Ambitions (#252): met once their readings reach their targets, after the chapters. */
const ambitions: Stage = (station, { power }) => stepAmbitions(station, power);
/** Free play's eras (#253): announced, begun and ended, before the board draws at their pay. */
const eras: Stage = (station) => stepEras(station);

const STAGES: Stage[] = [roles, events, contracts, world, eras, board, breakthroughs, standDown, sponsorHolds, escalation, scrubs, run, arrivals, docking, spin, supplies, greenhouses, orbitEnd, development, harvester, workshops, jobs, wear, fire, debris, chapters, ambitions, roles, crew, fatigue];

/**
 * The campaign's part of a tick, run after the station's systems so it can see
 * what changed: each stage in turn takes the station and returns it with its
 * campaign updated, adding news as it goes.
 */
export function settleCampaign(before: Station, after: Station, power: PowerReport): Station {
  if (!after.campaign) return after;
  const tick: TickContext = { before, after, power };
  return STAGES.reduce((station, stage) => stage(station, tick), after);
}

/** One stage of the campaign's tick on its own, for tests. */
export const CAMPAIGN_STAGES = { roles, events, contracts, world, eras, board, breakthroughs, standDown, sponsorHolds, escalation, scrubs, run, arrivals, docking, spin, supplies, greenhouses, orbitEnd, development, harvester, workshops, jobs, wear, fire, debris, chapters, ambitions, crew, fatigue } as const;
