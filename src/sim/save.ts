// Saves: a station as versioned JSON, and back. Loading checks everything, so
// a broken or hand-edited file is rejected with a clear message rather than
// breaking the game. Undo history isn't saved: undo starts fresh after a load.
import {
  UNLOCKS,
  type UnlockId,
  CONTRACTS,
  type Contract,
  type Goal,
  type Hold,
  type RewardChoice,
  type Complication,
  type ContractId,
  JOB_TICKS,
  LAUNCH_VEHICLES,
  type LaunchVehicleId,
  CAMPAIGN_ECONOMY,
  CAMPAIGN_START,
  CHALLENGES,
  DIFFICULTIES,
  EQUIPMENT_TYPES,
  MODULE_TYPES,
  type Challenge,
  type ChallengeId,
  type EquipmentTypeId,
  type ModuleTypeId,
} from "./content";
import type { CampaignState } from "./campaign";
import { contractById, type ContractRun, type ExperimentRun, type Offer } from "./contracts";
import type { Job } from "./jobs";
import type { LaunchOrder } from "./launches";
import { hardpointsOf } from "./equipment";
import { footprintOf, type Rotation } from "./geometry";
import { connectedToCore } from "./placement";
import { bedsOf, crewOf, type Air, type Attachment, type ChallengeRun, type PlacedModule, type Station } from "./station";

/**
 * Bump when the format changes, and teach `loadStation` to upgrade older files.
 * 1: first format. 2: adds `challenge` (version 1 files load in free play).
 * 3: power shedding goes item by item: `powerRunningUpTo` (a tier per module)
 *    becomes `powerLoadsRunning` (a count of loads). Older files start with
 *    nothing recorded as shed, which settles within a tick.
 * 4: adds `campaign` (older files load as sandbox stations).
 */
export const SAVE_VERSION = 4;
const GAME = "orbitwright";

type SavedStation = Omit<Station, "history">;

export function saveStation(station: Station): string {
  const { history: _history, ...state } = station;
  const saved: SavedStation = state;
  return JSON.stringify({ game: GAME, version: SAVE_VERSION, station: saved }, null, 1);
}

export type LoadResult = { ok: true; station: Station } | { ok: false; message: string };

export function loadStation(text: string): LoadResult {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return { ok: false, message: "That isn't a station file: it couldn't be read as JSON." };
  }
  try {
    return { ok: true, station: readFile(file) };
  } catch (error) {
    if (error instanceof SaveError) return { ok: false, message: error.message };
    throw error;
  }
}

class SaveError extends Error {}

function fail(message: string): never {
  throw new SaveError(message);
}

function readFile(file: unknown): Station {
  const top = object(file, "file");
  if (top.game !== GAME) fail("That isn't a station file from this game.");
  const version = top.version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) fail("That isn't a station file: it has no version.");
  if (version > SAVE_VERSION) fail("That file comes from a newer version of the game. Reload the page to update, then try again.");
  const s = object(top.station, "station");

  const modules = array(s.modules, "modules").map((m, i) => readModule(m, i));
  const station: Station = {
    orbit: s.orbit === "LEO" ? "LEO" : fail("The station's orbit isn't one the game knows."),
    tick: wholeNumber(s.tick, "tick"),
    modules,
    nextModuleId: wholeNumber(s.nextModuleId, "nextModuleId"),
    batteries: record(s.batteries, "batteries", (v, k) => amount(v, `batteries.${k}`)),
    powerLoadsRunning:
      version < 3 ? {} : record(s.powerLoadsRunning, "powerLoadsRunning", (v, k) => wholeNumber(v, `powerLoadsRunning.${k}`)),
    air: record(s.air, "air", (v, k) => readAir(v, `air.${k}`)),
    water: record(s.water, "water", (v, k) => amount(v, `water.${k}`)),
    temperature: record(s.temperature, "temperature", (v, k) => finite(v, `temperature.${k}`)),
    redTicks: record(s.redTicks, "redTicks", (v, k) => wholeNumber(v, `redTicks.${k}`)),
    offline: array(s.offline, "offline").map((v, i) => wholeNumber(v, `offline.${i}`)),
    abandoned: boolean(s.abandoned, "abandoned"),
    abandonedBecause:
      s.abandonedBecause === null ||
      s.abandonedBecause === "temperature" ||
      s.abandonedBecause === "o2" ||
      s.abandonedBecause === "co2" ||
      s.abandonedBecause === "water" ||
      s.abandonedBecause === "food" ||
      s.abandonedBecause === "room"
        ? s.abandonedBecause
        : fail("Part of the save is broken: abandonedBecause isn't valid."),
    difficulty:
      typeof s.difficulty === "string" && s.difficulty in DIFFICULTIES
        ? (s.difficulty as Station["difficulty"])
        : fail("Part of the save is broken: its difficulty isn't one the game knows."),
    data: record(s.data, "data", (v, k) => amount(v, `data.${k}`)),
    downlinked: amount(s.downlinked, "downlinked"),
    dataLost: amount(s.dataLost, "dataLost"),
    // Version 1 files predate challenges.
    challenge: version < 2 ? null : readChallenge(s.challenge),
    // Files before version 4 predate the campaign.
    campaign: version < 4 ? null : readCampaign(s.campaign),
    history: [],
  };
  checkLayout(station);
  return station;
}

function readModule(value: unknown, index: number): PlacedModule {
  const m = object(value, `modules.${index}`);
  const type = m.type;
  if (typeof type !== "string" || !(type in MODULE_TYPES)) fail(`Module ${index + 1} has a module type the game doesn't know.`);
  const moduleType = MODULE_TYPES[type as ModuleTypeId];
  const position = object(m.position, `modules.${index}.position`);
  const rotation = m.rotation;
  if (rotation !== 0 && rotation !== 90 && rotation !== 180 && rotation !== 270) fail(`Module ${index + 1} has a rotation that isn't a quarter turn.`);
  const mounts = (key: "slots" | "hardpoints", count: number, mount: "internal" | "external") => {
    const list = array(m[key], `modules.${index}.${key}`);
    if (list.length !== count) fail(`Module ${index + 1} should have ${count} ${key}, not ${list.length}.`);
    return list.map((e) => {
      if (e === null) return null;
      if (typeof e !== "string" || !(e in EQUIPMENT_TYPES)) fail(`Module ${index + 1} holds equipment the game doesn't know.`);
      const equipment = EQUIPMENT_TYPES[e as EquipmentTypeId];
      if (equipment.mount !== mount) {
        fail(`Module ${index + 1}: ${equipment.name} ${equipment.mount === "external" ? "goes on a hardpoint" : "goes in a slot"}.`);
      }
      return e as EquipmentTypeId;
    });
  };
  return {
    id: wholeNumber(m.id, `modules.${index}.id`),
    type: type as ModuleTypeId,
    position: { x: integer(position.x, `modules.${index}.position.x`), y: integer(position.y, `modules.${index}.position.y`) },
    rotation: rotation as Rotation,
    slots: mounts("slots", moduleType.slots, "internal"),
    hardpoints: mounts("hardpoints", moduleType.hardpoints.length, "external"),
    crew: wholeNumber(m.crew, `modules.${index}.crew`),
    ...(m.attachment === undefined ? {} : { attachment: readAttachment(m.attachment, `modules.${index}.attachment`) }),
  };
}

function readAttachment(value: unknown, field: string): Attachment {
  const a = object(value, field);
  if (a.stage === "docking") return { stage: "docking", until: wholeNumber(a.until, `${field}.until`) };
  if (a.stage === "hook-up") return { stage: "hook-up" };
  return fail(`Part of the save is broken: ${field}.stage isn't valid.`);
}

/** The layout must be one the game itself would have let you build. */
function checkLayout(station: Station): void {
  const { modules } = station;
  const seed = modules[0]?.type;
  if (seed !== "core-node" && !(seed === "docking-hub" && station.campaign)) fail("The station doesn't start from a core node.");
  const ids = new Set(modules.map((m) => m.id));
  if (ids.size !== modules.length) fail("Two modules share an id.");
  if (modules.some((m) => m.id >= station.nextModuleId)) fail("Part of the save is broken: nextModuleId is too low.");

  const cells = new Set<string>();
  for (const m of modules) {
    for (const c of footprintOf(m)) {
      const key = `${c.x},${c.y}`;
      if (cells.has(key)) fail("Two modules overlap.");
      cells.add(key);
    }
  }
  if (connectedToCore(modules).size !== modules.length) fail("Not every module is connected to the station.");

  for (const m of modules) {
    if (hardpointsOf(station, m).some((h) => h.blocked && h.equipment)) fail("Equipment sits on a blocked hardpoint.");
    if (hardpointsOf(station, m).some((h) => h.taken && h.equipment)) fail("Two pieces of external equipment share one cell.");
    if (m.crew > 0 && !MODULE_TYPES[m.type].pressurised) fail("Crew are aboard an unpressurised module.");
  }
  if (crewOf(modules) > bedsOf(modules)) fail("There are more crew than beds.");
}

// Small readers that name the field they reject.

function object(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) fail(`Part of the save is broken: ${field} is missing.`);
  return value as Record<string, unknown>;
}

function array(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) fail(`Part of the save is broken: ${field} is missing.`);
  return value;
}

function record<T>(value: unknown, field: string, read: (v: unknown, key: string) => T): Record<string, T> {
  const o = object(value, field);
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, read(v, k)]));
}

function finite(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) fail(`Part of the save is broken: ${field} isn't a number.`);
  return value;
}

function amount(value: unknown, field: string): number {
  const n = finite(value, field);
  if (n < 0) fail(`Part of the save is broken: ${field} is below zero.`);
  return n;
}

function integer(value: unknown, field: string): number {
  const n = finite(value, field);
  if (!Number.isInteger(n)) fail(`Part of the save is broken: ${field} isn't a whole number.`);
  return n;
}

function wholeNumber(value: unknown, field: string): number {
  const n = integer(value, field);
  if (n < 0) fail(`Part of the save is broken: ${field} is below zero.`);
  return n;
}


function boolean(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") fail(`Part of the save is broken: ${field} isn't true or false.`);
  return value;
}

function readChallenge(value: unknown): ChallengeRun | null {
  if (value === null) return null;
  const c = object(value, "challenge");
  const id = c.id;
  if (typeof id !== "string" || !CHALLENGES.some((known) => known.id === id)) fail("The save's challenge isn't one the game knows.");
  const outcome = c.outcome;
  if (outcome !== "running" && outcome !== "won" && outcome !== "failed") fail("Part of the save is broken: challenge.outcome isn't valid.");
  const holds = (CHALLENGES.find((known) => known.id === id) as Challenge).holds.length;
  const lapses = array(c.lapses, "challenge.lapses").map((v, i) => wholeNumber(v, `challenge.lapses.${i}`));
  if (lapses.length !== holds) fail("Part of the save is broken: challenge.lapses doesn't match the challenge.");
  return {
    id: id as ChallengeId,
    startTick: wholeNumber(c.startTick, "challenge.startTick"),
    downlinkedAtStart: amount(c.downlinkedAtStart, "challenge.downlinkedAtStart"),
    lapses,
    outcome,
    endedTick: c.endedTick === null ? null : wholeNumber(c.endedTick, "challenge.endedTick"),
    failedBecause:
      c.failedBecause === null || typeof c.failedBecause === "string"
        ? c.failedBecause
        : fail("Part of the save is broken: challenge.failedBecause isn't text."),
  };
}

function readCampaign(value: unknown): CampaignState | null {
  if (value === null) return null;
  const c = object(value, "campaign");
  const uint32 = (v: unknown, field: string) => {
    const n = wholeNumber(v, field);
    if (n > 0xffffffff) fail(`Part of the save is broken: ${field} is too large.`);
    return n;
  };
  const points = (v: unknown, field: string) => {
    const n = amount(v, field);
    if (n > CAMPAIGN_ECONOMY.publicInterest.max) fail(`Part of the save is broken: ${field} is above ${CAMPAIGN_ECONOMY.publicInterest.max}.`);
    return n;
  };
  return {
    seed: uint32(c.seed, "campaign.seed"),
    random: uint32(c.random, "campaign.random"),
    money: finite(c.money, "campaign.money"),
    publicInterest: points(c.publicInterest, "campaign.publicInterest"),
    publicInterestAtOrbitStart: points(c.publicInterestAtOrbitStart, "campaign.publicInterestAtOrbitStart"),
    ledger: array(c.ledger, "campaign.ledger").map((v, i) => {
      const e = object(v, `campaign.ledger.${i}`);
      return {
        orbit: wholeNumber(e.orbit, `campaign.ledger.${i}.orbit`),
        funding: amount(e.funding, `campaign.ledger.${i}.funding`),
        operatingCost: amount(e.operatingCost, `campaign.ledger.${i}.operatingCost`),
        publicInterestChange: finite(e.publicInterestChange, `campaign.ledger.${i}.publicInterestChange`),
      };
    }),
    // Campaigns saved before the cargo hold get the starting supplies, and measure water from their next orbit.
    waterAtOrbitStart: c.cargo === undefined ? 0 : amount(c.waterAtOrbitStart, "campaign.waterAtOrbitStart"),
    waterUsedLastOrbit:
      c.cargo === undefined || c.waterUsedLastOrbit === null ? null : finite(c.waterUsedLastOrbit, "campaign.waterUsedLastOrbit"),
    cargo: c.cargo === undefined ? { ...CAMPAIGN_START.cargo, equipment: {} } : readCargo(c.cargo),
    // Campaigns saved before launches have none booked.
    launches: c.launches === undefined ? [] : array(c.launches, "campaign.launches").map((v, i) => readLaunch(v, `campaign.launches.${i}`)),
    nextLaunchId: c.nextLaunchId === undefined ? 1 : wholeNumber(c.nextLaunchId, "campaign.nextLaunchId"),
    // Campaigns saved before the job queue have none.
    jobs: c.jobs === undefined ? [] : array(c.jobs, "campaign.jobs").map((v, i) => readJob(v, `campaign.jobs.${i}`)),
    nextJobId: c.nextJobId === undefined ? 1 : wholeNumber(c.nextJobId, "campaign.nextJobId"),
    // Campaigns saved before contracts start with an empty board, redrawn at the next refresh.
    board: c.board === undefined ? [] : array(c.board, "campaign.board").map((v, i) => readOffer(v, `campaign.board.${i}`)),
    nextOfferId: c.nextOfferId === undefined ? 1 : wholeNumber(c.nextOfferId, "campaign.nextOfferId"),
    contracts: c.contracts === undefined ? [] : array(c.contracts, "campaign.contracts").map((v, i) => readContractRun(v, `campaign.contracts.${i}`)),
    nextContractId: c.nextContractId === undefined ? 1 : wholeNumber(c.nextContractId, "campaign.nextContractId"),
    // Campaigns saved before docking have no arrivals waiting.
    arrivals:
      c.arrivals === undefined
        ? []
        : array(c.arrivals, "campaign.arrivals").map((v, i) => {
            const a = object(v, `campaign.arrivals.${i}`);
            return {
              id: wholeNumber(a.id, `campaign.arrivals.${i}.id`),
              module: moduleTypeOf(a.module, `campaign.arrivals.${i}.module`),
              ...(a.crew === undefined ? {} : { crew: wholeNumber(a.crew, `campaign.arrivals.${i}.crew`) }),
              ...(a.cargo === undefined ? {} : { cargo: readCargoAt(a.cargo, `campaign.arrivals.${i}.cargo`) }),
              ...(a.rotation === true ? { rotation: true } : {}),
            };
          }),
    nextArrivalId: c.nextArrivalId === undefined ? 1 : wholeNumber(c.nextArrivalId, "campaign.nextArrivalId"),
    // Campaigns saved before outcome notices have none to show.
    outcomes:
      c.outcomes === undefined
        ? []
        : array(c.outcomes, "campaign.outcomes").map((v, i) => {
            const o = object(v, `campaign.outcomes.${i}`);
            const text = (x: unknown, f: string) => (typeof x === "string" ? x : fail(`Part of the save is broken: ${f} isn't text.`));
            return {
              id: wholeNumber(o.id, `campaign.outcomes.${i}.id`),
              tick: wholeNumber(o.tick, `campaign.outcomes.${i}.tick`),
              title: text(o.title, `campaign.outcomes.${i}.title`),
              sponsor: text(o.sponsor, `campaign.outcomes.${i}.sponsor`),
              met: o.met === true,
              reason: o.reason === null || o.reason === undefined ? null : text(o.reason, `campaign.outcomes.${i}.reason`),
              money: finite(o.money, `campaign.outcomes.${i}.money`),
              publicInterest: finite(o.publicInterest, `campaign.outcomes.${i}.publicInterest`),
            };
          }),
    nextOutcomeId: c.nextOutcomeId === undefined ? 1 : wholeNumber(c.nextOutcomeId, "campaign.nextOutcomeId"),
    // Campaigns saved before crew decisions have none waiting.
    decisions:
      c.decisions === undefined
        ? []
        : array(c.decisions, "campaign.decisions").map((v, i) => {
            const d = object(v, `campaign.decisions.${i}`);
            const r = d.rotation === undefined ? undefined : object(d.rotation, `campaign.decisions.${i}.rotation`);
            return {
              id: wholeNumber(d.id, `campaign.decisions.${i}.id`),
              capsuleId: wholeNumber(d.capsuleId, `campaign.decisions.${i}.capsuleId`),
              ...(r
                ? {
                    rotation: {
                      crew: wholeNumber(r.crew, `campaign.decisions.${i}.rotation.crew`),
                      handoverUntil: wholeNumber(r.handoverUntil, `campaign.decisions.${i}.rotation.handoverUntil`),
                      leaving: r.leaving === null ? null : wholeNumber(r.leaving, `campaign.decisions.${i}.rotation.leaving`),
                    },
                  }
                : {}),
            };
          }),
    nextDecisionId: c.nextDecisionId === undefined ? 1 : wholeNumber(c.nextDecisionId, "campaign.nextDecisionId"),
    // Campaigns saved before cargo ships have nothing aboard what's docked.
    deliveries:
      c.deliveries === undefined
        ? []
        : array(c.deliveries, "campaign.deliveries").map((v, i) => {
            const d = object(v, `campaign.deliveries.${i}`);
            return {
              moduleId: wholeNumber(d.moduleId, `campaign.deliveries.${i}.moduleId`),
              cargo: readCargoAt(d.cargo, `campaign.deliveries.${i}.cargo`),
              ...(d.leavesAt === undefined ? {} : { leavesAt: wholeNumber(d.leavesAt, `campaign.deliveries.${i}.leavesAt`) }),
              ...(d.rotation === true ? { rotation: true } : {}),
            };
          }),
    // Campaigns saved before chapters and unlocks are in chapter 1 with nothing developed.
    chapter: c.chapter === undefined ? 1 : wholeNumber(c.chapter, "campaign.chapter"),
    chapterStartTick: c.chapterStartTick === undefined ? 0 : wholeNumber(c.chapterStartTick, "campaign.chapterStartTick"),
    milestonesMet:
      c.milestonesMet === undefined ? [] : array(c.milestonesMet, "campaign.milestonesMet").map((v, i) => wholeNumber(v, `campaign.milestonesMet.${i}`)),
    record:
      c.record === undefined
        ? { launchesArrived: 0, installs: 0 }
        : (() => {
            const r = object(c.record, "campaign.record");
            return { launchesArrived: wholeNumber(r.launchesArrived, "campaign.record.launchesArrived"), installs: wholeNumber(r.installs, "campaign.record.installs") };
          })(),
    developing:
      c.developing === undefined
        ? []
        : array(c.developing, "campaign.developing").map((v, i) => {
            const d = object(v, `campaign.developing.${i}`);
            return { id: unlockIdOf(d.id, `campaign.developing.${i}.id`), readyAt: wholeNumber(d.readyAt, `campaign.developing.${i}.readyAt`) };
          }),
    developed: c.developed === undefined ? [] : array(c.developed, "campaign.developed").map((v, i) => unlockIdOf(v, `campaign.developed.${i}`)),
    // Campaigns saved before reward choices have no money off.
    discounts:
      c.discounts === undefined
        ? []
        : array(c.discounts, "campaign.discounts").map((v, i) => {
            const d = object(v, `campaign.discounts.${i}`);
            return { unlock: unlockIdOf(d.unlock, `campaign.discounts.${i}.unlock`), money: amount(d.money, `campaign.discounts.${i}.money`) };
          }),
    // Campaigns saved before sponsor standing: every sponsor is new.
    standing:
      c.standing === undefined
        ? {}
        : Object.fromEntries(
            Object.entries(object(c.standing, "campaign.standing")).map(([sponsor, level]) => [sponsor, wholeNumber(level, `campaign.standing.${sponsor}`)]),
          ),
    // Campaigns saved before contracts rested have none resting.
    resting:
      c.resting === undefined
        ? []
        : array(c.resting, "campaign.resting").map((v, i) => {
            const r = object(v, `campaign.resting.${i}`);
            if (typeof r.contract !== "string") fail(`Part of the save is broken: campaign.resting.${i}.contract isn't text.`);
            return { contract: r.contract, until: wholeNumber(r.until, `campaign.resting.${i}.until`) };
          }),
    // Older saves list met contracts by id: they're all hand-written, so their kind is known.
    completed:
      c.completed === undefined
        ? []
        : array(c.completed, "campaign.completed").map((v, i) => {
            if (typeof v === "string") {
              const k = contractById(contractIdOf(v, `campaign.completed.${i}`));
              return { id: k.id, kind: k.kind };
            }
            const o = object(v, `campaign.completed.${i}`);
            if (typeof o.id !== "string") fail(`Part of the save is broken: campaign.completed.${i}.id isn't text.`);
            if (o.kind !== "commercial" && o.kind !== "research") fail(`Part of the save is broken: campaign.completed.${i}.kind isn't valid.`);
            return { id: o.id, kind: o.kind };
          }),
    news: array(c.news, "campaign.news").map((v, i) => {
      const n = object(v, `campaign.news.${i}`);
      if (typeof n.text !== "string") fail(`Part of the save is broken: campaign.news.${i}.text isn't text.`);
      return { tick: wholeNumber(n.tick, `campaign.news.${i}.tick`), text: n.text, change: finite(n.change, `campaign.news.${i}.change`) };
    }),
  };
}

function readEquipmentCounts(value: unknown, field: string): Partial<Record<EquipmentTypeId, number>> {
  return record(value, field, (v, k) => {
    if (!(k in EQUIPMENT_TYPES)) fail(`Part of the save is broken: ${field} lists equipment the game doesn't know.`);
    return wholeNumber(v, `${field}.${k}`);
  });
}

function readCargo(value: unknown): CampaignState["cargo"] {
  return readCargoAt(value, "campaign.cargo");
}

function readCargoAt(value: unknown, field: string): CampaignState["cargo"] {
  const c = object(value, field);
  const equipment = readEquipmentCounts(c.equipment, `${field}.equipment`);
  return { food: amount(c.food, `${field}.food`), water: amount(c.water, `${field}.water`), equipment };
}

function contractIdOf(value: unknown, field: string): ContractId {
  if (typeof value !== "string" || !CONTRACTS.some((c) => c.id === value)) fail(`Part of the save is broken: ${field} isn't a contract the game knows.`);
  return value as ContractId;
}

/**
 * A contract as saved: in full, or (in saves from before contracts were
 * carried in full) the id of a hand-written one.
 */
function readContract(value: unknown, field: string): Contract {
  if (typeof value === "string") return contractById(contractIdOf(value, field));
  const k = object(value, field);
  const text = (v: unknown, f: string) => (typeof v === "string" && v.length > 0 ? v : fail(`Part of the save is broken: ${field}.${f} isn't text.`));
  if (k.kind !== "commercial" && k.kind !== "research") fail(`Part of the save is broken: ${field}.kind isn't valid.`);
  const terms = (v: unknown, f: string) => {
    const t = object(v, `${field}.${f}`);
    return { money: amount(t.money, `${field}.${f}.money`), publicInterest: amount(t.publicInterest, `${field}.${f}.publicInterest`) };
  };
  const holds = array(k.holds, `${field}.holds`).map((v, i) => readHold(v, `${field}.holds.${i}`));
  const goals = array(k.goals, `${field}.goals`).map((v, i): Goal => {
    const g = object(v, `${field}.goals.${i}`);
    if (g.kind === "downlinked") return { kind: "downlinked", atLeast: amount(g.atLeast, `${field}.goals.${i}.atLeast`) };
    return fail(`Part of the save is broken: ${field}.goals.${i} isn't a goal the game knows.`);
  });
  const e = k.experiment === undefined ? undefined : object(k.experiment, `${field}.experiment`);
  return {
    id: text(k.id, "id"),
    kind: k.kind,
    sponsor: text(k.sponsor, "sponsor"),
    title: text(k.title, "title"),
    brief: text(k.brief, "brief"),
    orbits: wholeNumber(k.orbits, `${field}.orbits`),
    holds,
    goals,
    reward: terms(k.reward, "reward"),
    penalty: terms(k.penalty, "penalty"),
    ...(e
      ? {
          experiment: {
            rackHours: amount(e.rackHours, `${field}.experiment.rackHours`),
            minC: finite(e.minC, `${field}.experiment.minC`),
            maxC: finite(e.maxC, `${field}.experiment.maxC`),
            dataGB: amount(e.dataGB, `${field}.experiment.dataGB`),
          },
        }
      : {}),
    ...(typeof k.template === "string" ? { template: k.template } : {}),
    ...(k.rewardChoices === undefined
      ? {}
      : { rewardChoices: array(k.rewardChoices, `${field}.rewardChoices`).map((v, i) => readRewardChoice(v, `${field}.rewardChoices.${i}`)) }),
    ...(k.complication === undefined ? {} : { complication: readComplication(k.complication, `${field}.complication`, terms) }),
    ...(k.starter === true ? { starter: true } : {}),
    ...(k.fromChapter === undefined ? {} : { fromChapter: wholeNumber(k.fromChapter, `${field}.fromChapter`) }),
  };
}

/** A contract's hold, of any kind the game knows. */
function readHold(value: unknown, field: string): Hold {
  const h = object(value, field);
  if (h.kind === "crew" || h.kind === "racks" || h.kind === "portsFree") return { kind: h.kind, atLeast: wholeNumber(h.atLeast, `${field}.atLeast`) };
  if (h.kind === "coolerThan") return { kind: "coolerThan", celsius: finite(h.celsius, `${field}.celsius`) };
  if (h.kind === "fitted") {
    if (typeof h.equipment !== "string" || !(h.equipment in EQUIPMENT_TYPES)) fail(`Part of the save is broken: ${field}.equipment isn't known.`);
    return { kind: "fitted", equipment: h.equipment as EquipmentTypeId, atLeast: wholeNumber(h.atLeast, `${field}.atLeast`) };
  }
  if (h.kind === "online") return { kind: "online", module: moduleTypeOf(h.module, `${field}.module`) };
  if (h.kind === "moduleCooler") return { kind: "moduleCooler", module: moduleTypeOf(h.module, `${field}.module`), celsius: finite(h.celsius, `${field}.celsius`) };
  return fail(`Part of the save is broken: ${field} isn't a hold the game knows.`);
}

function readComplication(
  value: unknown,
  field: string,
  terms: (v: unknown, f: string) => { money: number; publicInterest: number },
): Complication {
  const c = object(value, field);
  if (c.kind !== "extension" && c.kind !== "tighter" && c.kind !== "addon") fail(`Part of the save is broken: ${field}.kind isn't a complication the game knows.`);
  if (typeof c.text !== "string") fail(`Part of the save is broken: ${field}.text isn't text.`);
  const hold = c.hold === undefined ? undefined : readHold(c.hold, `${field}.hold`);
  return {
    kind: c.kind,
    at: amount(c.at, `${field}.at`),
    text: c.text,
    orbits: wholeNumber(c.orbits, `${field}.orbits`),
    ...(hold ? { hold } : {}),
    ...(c.downlinkGB === undefined ? {} : { downlinkGB: amount(c.downlinkGB, `${field}.downlinkGB`) }),
    ...(c.rackHours === undefined ? {} : { rackHours: amount(c.rackHours, `${field}.rackHours`) }),
    // terms() reads relative to the contract's field: pass the part after it.
    reward: terms(c.reward, "complication.reward"),
  };
}

function readRewardChoice(value: unknown, field: string): RewardChoice {
  const r = object(value, field);
  if (r.kind === "money") return { kind: "money", money: amount(r.money, `${field}.money`) };
  if (r.kind === "interest") return { kind: "interest", publicInterest: amount(r.publicInterest, `${field}.publicInterest`) };
  if (r.kind === "discount") return { kind: "discount", unlock: unlockIdOf(r.unlock, `${field}.unlock`), money: amount(r.money, `${field}.money`) };
  return fail(`Part of the save is broken: ${field} isn't a reward the game knows.`);
}

function readOffer(value: unknown, field: string): Offer {
  const o = object(value, field);
  return {
    offerId: wholeNumber(o.offerId, `${field}.offerId`),
    contract: readContract(o.contract, `${field}.contract`),
    ...(o.teaser === true ? { teaser: true } : {}),
  };
}

function readContractRun(value: unknown, field: string): ContractRun {
  const r = object(value, field);
  const contract = readContract(r.contract, `${field}.contract`);
  const lapses = array(r.lapses, `${field}.lapses`).map((v, i) => wholeNumber(v, `${field}.lapses.${i}`));
  if (lapses.length !== contract.holds.length) fail(`Part of the save is broken: ${field}.lapses doesn't match the contract.`);
  return {
    id: wholeNumber(r.id, `${field}.id`),
    contract,
    acceptedTick: wholeNumber(r.acceptedTick, `${field}.acceptedTick`),
    downlinkedAtStart: amount(r.downlinkedAtStart, `${field}.downlinkedAtStart`),
    lapses,
    ...(r.rewardChoice === undefined ? {} : { rewardChoice: wholeNumber(r.rewardChoice, `${field}.rewardChoice`) }),
    ...(r.complication === undefined
      ? {}
      : r.complication === "pending" || r.complication === "taken" || r.complication === "refused"
        ? { complication: r.complication }
        : fail(`Part of the save is broken: ${field}.complication isn't valid.`)),
    ...(r.experiment === undefined ? {} : { experiment: readExperimentRun(r.experiment, `${field}.experiment`) }),
  };
}

function readExperimentRun(value: unknown, field: string): ExperimentRun {
  const e = object(value, field);
  const rack = e.rack === null ? null : object(e.rack, `${field}.rack`);
  return {
    rack: rack === null ? null : { moduleId: wholeNumber(rack.moduleId, `${field}.rack.moduleId`), slot: wholeNumber(rack.slot, `${field}.rack.slot`) },
    runTicks: wholeNumber(e.runTicks, `${field}.runTicks`),
    goodTicks: wholeNumber(e.goodTicks, `${field}.goodTicks`),
    progressTicks: wholeNumber(e.progressTicks, `${field}.progressTicks`),
    downlinkedAtFinish: e.downlinkedAtFinish === null ? null : amount(e.downlinkedAtFinish, `${field}.downlinkedAtFinish`),
  };
}

function readJob(value: unknown, field: string): Job {
  const j = object(value, field);
  const kind = j.kind;
  if (kind !== "install" && kind !== "removal" && kind !== "hook-up" && kind !== "unload") fail(`Part of the save is broken: ${field}.kind isn't a job the game knows.`);
  const base = {
    id: wholeNumber(j.id, `${field}.id`),
    kind: kind as Job["kind"],
    moduleId: wholeNumber(j.moduleId, `${field}.moduleId`),
    progress: wholeNumber(j.progress, `${field}.progress`),
    ...(j.method === "arm" ? { method: "arm" as const } : {}),
  };
  if (kind === "hook-up" || kind === "unload") return { ...base, duration: wholeNumber(j.duration, `${field}.duration`) };
  if (typeof j.equipment !== "string" || !(j.equipment in EQUIPMENT_TYPES)) fail(`Part of the save is broken: ${field}.equipment isn't known.`);
  const mount = object(j.mount, `${field}.mount`);
  if (mount.kind !== "slot" && mount.kind !== "hardpoint") fail(`Part of the save is broken: ${field}.mount isn't a slot or hardpoint.`);
  return {
    ...base,
    mount: { kind: mount.kind, index: wholeNumber(mount.index, `${field}.mount.index`) },
    equipment: j.equipment as EquipmentTypeId,
    // Jobs saved before durations were stored are inside work.
    duration: j.duration === undefined ? JOB_TICKS[kind as "install" | "removal"] : wholeNumber(j.duration, `${field}.duration`),
  };
}

function unlockIdOf(value: unknown, field: string): UnlockId {
  if (typeof value !== "string" || !(value in UNLOCKS)) fail(`Part of the save is broken: ${field} isn't an unlock the game knows.`);
  return value as UnlockId;
}

function moduleTypeOf(value: unknown, field: string): ModuleTypeId {
  if (typeof value !== "string" || !(value in MODULE_TYPES)) fail(`Part of the save is broken: ${field} isn't a module the game knows.`);
  return value as ModuleTypeId;
}

function readLaunch(value: unknown, field: string): LaunchOrder {
  const l = object(value, field);
  if (typeof l.vehicle !== "string" || !(l.vehicle in LAUNCH_VEHICLES)) fail(`Part of the save is broken: ${field}.vehicle isn't a launch vehicle.`);
  const m = object(l.manifest, `${field}.manifest`);
  return {
    id: wholeNumber(l.id, `${field}.id`),
    vehicle: l.vehicle as LaunchVehicleId,
    window: wholeNumber(l.window, `${field}.window`),
    manifest: {
      equipment: readEquipmentCounts(m.equipment, `${field}.manifest.equipment`),
      food: amount(m.food, `${field}.manifest.food`),
      water: amount(m.water, `${field}.manifest.water`),
      ...(m.module === undefined ? {} : { module: moduleTypeOf(m.module, `${field}.manifest.module`) }),
      ...(m.crew === undefined ? {} : { crew: wholeNumber(m.crew, `${field}.manifest.crew`) }),
      ...(m.rotation === true ? { rotation: true } : {}),
    },
    paid: amount(l.paid, `${field}.paid`),
  };
}

function readAir(value: unknown, field: string): Air {
  const a = object(value, field);
  return { o2: amount(a.o2, `${field}.o2`), co2: amount(a.co2, `${field}.co2`) };
}
