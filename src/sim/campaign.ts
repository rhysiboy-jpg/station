// The campaign: one station grown through chapters, with every part paid for,
// launched and installed. Campaign systems are simulation features the sandbox
// leaves switched off; a station has campaign state, or none.
import {
  CAMPAIGN_ECONOMY,
  CAMPAIGN_START,
  BOARD,
  CREW,
  LAUNCH_VEHICLES,
  type UnlockId,
  LAUNCH_WINDOWS_AHEAD,
  MODULE_TYPES,
  PUBLIC_INTEREST_EVENTS,
  isSpacecraft,
  type EquipmentTypeId,
  type PublicInterestEvent,
} from "./content";
import type { Placement } from "./geometry";
import {
  contractProgress,
  drawBoard,
  topUpBoard,
  judgeContracts,
  shiftStanding,
  type ContractOutcome,
  type ContractProgress,
  type ContractRun,
  type Offer,
} from "./contracts";
import { templateOf } from "./generator";
import { departShips, finishDocking, finishRotations, type Arrival, type Cargo, type CrewDecision, type Delivery } from "./docking";
import { chapterOf, milestoneProgress, stepChapters, type MilestoneProgress } from "./chapters";
import { finishDevelopment, unlockReports, type Development, type UnlockReport } from "./unlocks";
import { jobAssignments, jobReports, stepJobs, type Job, type JobReport } from "./jobs";
import { arrivingAt, launchReport, launchWindowsAfter, type LaunchOrder, type LaunchReport } from "./launches";
import { lifeSupportOf } from "./lifeSupport";
import { powerReport, type PowerReport } from "./power";
import { networksOf } from "./networks";
import { bedsOf, crewOf, createStation, moduleById, newModule, type ModuleId, type PlacedModule, type Station } from "./station";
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
}

/** Something that happened, told as news, and what it did to public interest. */
export interface NewsItem {
  tick: number;
  text: string;
  /** Points of public interest it moved (0 for news that moves nothing). */
  change: number;
}

/** What waits on the station to be installed or used. Supplies are in kg. */
export interface CargoHold {
  food: number;
  /** Water not yet in a tank: it tops the tanks up as they empty. */
  water: number;
  /** Pieces of each type of equipment. */
  equipment: Partial<Record<EquipmentTypeId, number>>;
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
  /** Crew capsules docked beside an older escape vehicle, waiting for the player: keep it, or send it home. */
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
  /** Standing with each sponsor, by name: 0 new, 1 trusted, 2 favoured. Absent is new. */
  standing: Record<string, number>;
}

/**
 * A Decision waiting for the player: where a spacecraft docks (by arrival),
 * whether an old crew capsule goes home (by crew decision), or whether to take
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
  /** The tick the board is next redrawn. */
  boardRefreshesAt: number;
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
  unlocks: UnlockReport[];
  /** Standing with each sponsor met or failed so far, by name: 0 new, 1 trusted, 2 favoured. */
  standing: Record<string, number>;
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

const fundingFor = (campaign: CampaignState) => funding.base + funding.perPoint * campaign.publicInterest;
// A docked spacecraft (escape vehicle, cargo ship) costs nothing to run.
const operatingCostFor = (station: Station) =>
  operatingCost.enabled
    ? crewOf(station.modules) * operatingCost.perCrew + station.modules.filter((m) => !isSpacecraft(m.type)).length * operatingCost.perModule
    : 0;

/** Seats in the escape vehicles among these modules. */
export const seatsOf = (modules: PlacedModule[]) => modules.reduce((sum, m) => sum + MODULE_TYPES[m.type].seats, 0);
/** In the campaign, crew can never outnumber beds, nor escape seats. */
export const crewCapOf = (modules: PlacedModule[]) => Math.min(bedsOf(modules), seatsOf(modules));

/** What the campaign looks like now, or null in the sandbox. */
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
    fundingPerOrbit: fundingFor(c),
    operatingCostPerOrbit: operatingCostFor(station),
    ledger: c.ledger,
    news: c.news,
    cargo: c.cargo,
    foodOrbitsLeft: foodPerOrbit(station) > 0 ? c.cargo.food / foodPerOrbit(station) : null,
    waterOrbitsLeft: c.waterUsedLastOrbit && c.waterUsedLastOrbit > 0 ? waterAboard(station) / c.waterUsedLastOrbit : null,
    waterAboard: waterAboard(station),
    windows: launchWindowsAfter(station.tick, LAUNCH_WINDOWS_AHEAD),
    launches: c.launches.map((l) => launchReport(station, l)),
    jobs: jobReports(station),
    crewOnJobs: jobAssignments(station).busy,
    board: c.board,
    contracts: c.contracts.map((run) => contractProgress(station, run, power ?? powerReport(station, false))),
    completed: c.completed,
    resting: c.resting,
    boardRefreshesAt: (Math.floor(station.tick / BOARD_TICKS) + 1) * BOARD_TICKS,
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
      oldVehicles: station.modules.filter((m) => m.type === "crew-vehicle" && m.id !== d.capsuleId && !m.attachment).map((m) => m.id),
    })),
    chapter: c.chapter,
    chapterTitle: chapterOf(c.chapter)?.title ?? null,
    briefing: chapterOf(c.chapter)?.briefing ?? [],
    milestones: milestoneProgress(station),
    unlocks: unlockReports(station),
    standing: c.standing,
  };
}

const foodPerOrbit = (station: Station) => (crewOf(station.modules) * CREW.foodPerDay) / ORBITS_PER_DAY;

/** kg of water in the tanks and the hold. */
const waterAboard = (station: Station) => lifeSupportOf(station).water.stored + (station.campaign?.cargo.water ?? 0);

/** Pours water from the hold into each water network's tanks, as far as they have room. */
function topUpTanks(station: Station, hold: number): { water: Station["water"]; hold: number } {
  const water = { ...station.water };
  for (const network of networksOf(station, "water")) {
    const members = network.moduleIds.map((id) => moduleById(station, id)).filter((m) => MODULE_TYPES[m.type].waterTank > 0);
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

/** A new campaign in low Earth orbit on Standard. The same seed always gives the same campaign. */
export function createCampaign(seed: number): Station {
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
    modules,
    nextModuleId: modules.length + 1,
    campaign: {
      seed: random,
      money: CAMPAIGN_START.money,
      publicInterest: interest.start,
      publicInterestAtOrbitStart: interest.start,
      ledger: [],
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
      standing: {},
    },
  };
  const drawn = drawBoard(station, random, 1, [], 1, true);
  return { ...station, campaign: { ...(station.campaign as CampaignState), ...drawn, waterAtOrbitStart: waterAboard(station) } };
}

const BOARD_TICKS = BOARD.refreshOrbits * TICKS_PER_ORBIT;
/** Outcomes kept for notices: enough for several orbits of endings. */
const OUTCOMES_KEPT = 10;

const clampInterest = (points: number) => Math.min(interest.max, Math.max(0, points));

/**
 * The campaign's part of a tick, run after the station's systems so it can see
 * what changed: events that move public interest, and at each orbit's end,
 * funding, operating cost and fade.
 */
export function settleCampaign(before: Station, after: Station, power: PowerReport): Station {
  const c = after.campaign;
  if (!c) return after;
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

  // Launches arriving unload into the hold. Water delivered isn't water used.
  let { money, ledger, publicInterestAtOrbitStart, waterAtOrbitStart, waterUsedLastOrbit } = c;

  // Contracts: those that ended pay or cost, with news.
  const judged = judgeContracts(before, power);
  const contracts = judged.running;
  const completed = [...c.completed];
  const resting = c.resting.filter((r) => r.until > after.tick);
  let { outcomes, nextOutcomeId } = c;
  const discounts = [...c.discounts];
  let standing = c.standing;
  for (const run of judged.complicated) {
    const k = run.contract;
    news.push({ tick: after.tick, text: `${k.sponsor} asks to change “${k.title}”: ${k.complication?.text ?? ""}`, change: 0 });
  }
  for (const end of judged.ended) {
    money += end.money;
    // Money off an unlock already developed, or being developed, is paid as money instead.
    if (end.discount) {
      if (c.developed.includes(end.discount.unlock) || c.developing.some((d) => d.id === end.discount?.unlock)) money += end.discount.money;
      else discounts.push(end.discount);
    }
    const moved = clampInterest(publicInterest + end.publicInterest) - publicInterest;
    publicInterest += moved;
    news.push({ tick: after.tick, text: end.text, change: moved });
    const k = end.contract;
    outcomes = [
      ...outcomes,
      { id: nextOutcomeId, tick: after.tick, title: k.title, sponsor: k.sponsor, met: end.met, reason: end.met ? null : (end.reason ?? null), money: end.money, publicInterest: moved },
    ].slice(-OUTCOMES_KEPT);
    nextOutcomeId += 1;
    // Sponsors remember: met raises standing with them, failed lowers it.
    const shifted = shiftStanding(standing, k.sponsor, end.met ? 1 : -1);
    standing = shifted.standing;
    if (shifted.news) news.push({ tick: after.tick, text: shifted.news, change: 0 });
    if (end.met) {
      completed.push({ id: end.contract.id, kind: end.contract.kind });
      // A met contract's template rests, so the same kind of work doesn't come straight back.
      resting.push({ contract: templateOf(end.contract), until: after.tick + BOARD.restOrbits * TICKS_PER_ORBIT });
    }
  }
  // The board is redrawn every few orbits, leaving out contracts already running,
  // and topped up every orbit with contracts the station could meet.
  let { board, random, nextOfferId } = c;
  const away = [...contracts.map((r) => templateOf(r.contract)), ...resting.map((r) => r.contract)];
  if (after.tick % BOARD_TICKS === 0) {
    ({ board, random, nextOfferId } = drawBoard(after, random, nextOfferId, away, c.chapter));
  } else if (after.tick % TICKS_PER_ORBIT === 0) {
    ({ board, random, nextOfferId } = topUpBoard({ ...after, campaign: { ...c, board, random, nextOfferId } }, away));
  }

  // Launches arriving wait in the dock queue, their cargo aboard: a crew launch
  // as a crew capsule, a module on its carrier, and any other cargo as a cargo ship.
  let { arrivals, nextArrivalId } = c;
  const arriving = arrivingAt(c.launches, after.tick);
  const record = { ...c.record, launchesArrived: c.record.launchesArrived + arriving.length };
  for (const launch of arriving) {
    const { food, water, equipment } = launch.manifest;
    const cargo: Cargo = { food, water, equipment: { ...equipment } };
    const module = launch.manifest.crew ? "crew-vehicle" : (launch.manifest.module ?? "cargo-ship");
    arrivals = [
      ...arrivals,
      { id: nextArrivalId, module, ...(launch.manifest.crew ? { crew: launch.manifest.crew } : {}), ...(launch.manifest.rotation ? { rotation: true } : {}), cargo },
    ];
    nextArrivalId += 1;
    const n = launch.manifest.crew ?? 0;
    news.push({
      tick: after.tick,
      text: n
        ? `${n} new crew member${n === 1 ? " has" : "s have"} arrived. Choose a docking port for their capsule.`
        : module === "cargo-ship"
          ? `A cargo ship has arrived from the ${LAUNCH_VEHICLES[launch.vehicle].name.toLowerCase()}. Choose a docking port for it.`
          : `A ${MODULE_TYPES[module].name.toLowerCase()} has arrived. Choose a port for it to dock at.`,
      change: 0,
    });
  }
  const launches = arriving.length > 0 ? c.launches.filter((l) => !arriving.includes(l)) : c.launches;

  // What has finished docking unloads its supplies into the hold; unloaded cargo ships leave.
  const docked = finishDocking({ ...after, campaign: { ...c, arrivals, nextArrivalId } });
  for (const text of docked.news) news.push({ tick: after.tick, text, change: 0 });
  waterAtOrbitStart += docked.water;
  const handedOver = finishRotations(docked.station);
  for (const text of handedOver.news) news.push({ tick: after.tick, text, change: 0 });
  const departed = departShips(handedOver.station);
  for (const text of departed.news) news.push({ tick: after.tick, text, change: 0 });
  const dockedCampaign = departed.station.campaign as CampaignState;
  const delivered = dockedCampaign.cargo;

  // Crew eat from the hold, and the hold tops up the tanks.
  const eaten = Math.min(delivered.food, (crewOf(before.modules) * CREW.foodPerDay * SECONDS_PER_TICK) / 86_400);
  const poured = topUpTanks(departed.station, delivered.water);
  const cargo: CargoHold = { ...delivered, food: delivered.food - eaten, water: poured.hold };
  const settled: Station = { ...departed.station, water: poured.water, campaign: { ...dockedCampaign, cargo } };

  if (after.tick % TICKS_PER_ORBIT === 0) {
    const aboard = waterAboard(settled);
    waterUsedLastOrbit = waterAtOrbitStart - aboard;
    waterAtOrbitStart = aboard;
    const paid = fundingFor({ ...c, publicInterest });
    const cost = operatingCostFor(after);
    publicInterest = clampInterest(publicInterest - interest.fadePerOrbit);
    money += paid - cost;
    ledger = [
      ...ledger,
      { orbit: after.tick / TICKS_PER_ORBIT, funding: paid, operatingCost: cost, publicInterestChange: publicInterest - publicInterestAtOrbitStart },
    ].slice(-CAMPAIGN_ECONOMY.ledgerOrbits);
    publicInterestAtOrbitStart = publicInterest;
  }

  // Unlocks that have finished development.
  const development = finishDevelopment(after);
  for (const text of development.news) news.push({ tick: after.tick, text, change: 0 });

  return stepChapters(stepJobs(before, {
    ...settled,
    campaign: {
      ...c,
      cargo,
      money,
      publicInterest,
      publicInterestAtOrbitStart,
      ledger,
      news: news.slice(-CAMPAIGN_ECONOMY.newsKept),
      waterAtOrbitStart,
      waterUsedLastOrbit,
      launches,
      contracts,
      completed,
      resting,
      board,
      random,
      nextOfferId,
      arrivals,
      nextArrivalId,
      deliveries: dockedCampaign.deliveries,
      outcomes,
      nextOutcomeId,
      decisions: dockedCampaign.decisions,
      nextDecisionId: dockedCampaign.nextDecisionId,
      jobs: dockedCampaign.jobs,
      nextJobId: dockedCampaign.nextJobId,
      developing: development.developing,
      developed: development.developed,
      discounts,
      standing,
      record,
    },
  }));
}
