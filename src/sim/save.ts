// Saves: a station as versioned JSON, and back. Loading checks everything, so
// a broken or hand-edited file is rejected with a clear message rather than
// breaking the game. Undo history isn't saved: undo starts fresh after a load.
import { openingIfMissed } from "./chapters";
import { tidyCrew, type CrewMember } from "./crewRecords";
import type { MoneyLine } from "./money";
import {
  UNLOCKS,
  type UnlockId,
  CONTRACTS,
  PROGRAMMES,
  BLOCS,
  BREAKTHROUGH,
  AMBITIONS,
  type AmbitionId,
  ERAS,
  type EraId,
  type BlocId,
  type ProgrammeId,
  type Contract,
  type Experiment,
  type Goal,
  type Hold,
  type HostTerms,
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
  type ModuleType, type ModuleTypeId,
} from "./content";
import type { CampaignState } from "./campaign";
import type { Crop } from "./greenhouse";
import type { LateGameState } from "./ambitions";
import type { EraState } from "./eras";
import {
  absentAs,
  amount,
  array,
  boolean,
  checked,
  fail,
  finite,
  integer,
  list,
  names,
  nullable,
  object,
  oneOf,
  optional,
  record,
  recordOf,
  SaveError,
  flag,
  shape,
  text,
  wholeNumber,
  type Fields,
  type Reader,
  plain,
} from "./schema";
import { readMission, readyMission } from "./mission";
import { knownSponsor } from "./generator";
import { FORMER_SPONSOR_WORDS } from "./templates";
import { contractById, type ContractRun } from "./contracts";
import type { Offer } from "./board";
import type { ExperimentRun } from "./experiments";
import { LAUNCH_HOLDS, type HostRun } from "./hosting";
import type { Job } from "./jobs";
import type { LaunchOrder } from "./launches";
import { holdFields, isHoldKind } from "./challenge";
import { hardpointsOf, lengthOnHardpoint, roomFor, withMount } from "./equipment";
import { heldCells, type Rotation } from "./geometry";
import { connectedToCore } from "./placement";
import { touristsFor } from "./spaceport";
import { ABANDON_CAUSES, bedsOf, crewOf, type Air, type Fire, type Attachment, type Leak, type ChallengeRun, type PlacedModule, type Station } from "./station";

/**
 * Bump when the format changes, and teach `loadStation` to upgrade older files.
 * 1: first format. 2: adds `challenge` (version 1 files load in free play).
 * 3: power shedding goes item by item: `powerRunningUpTo` (a tier per module)
 *    becomes `powerLoadsRunning` (a count of loads). Older files start with
 *    nothing recorded as shed, which settles within a tick.
 * 4: adds `campaign` (older files load as sandbox stations).
 * 5: wide modules' ports are in line (#351). Modules in older files keep their former ports.
 * 6: solar panels are three cells long (#352). In older files, one with no room for that stays a cell long.
 */
export const SAVE_VERSION = 6;
/** The game's first name (#422), which players never see. It stays, so files from before the new name open, and new ones open in older copies. */
const GAME = "orbitwright";

type SavedStation = Omit<Station, "history">;

export function saveStation(station: Station): string {
  const { history: _history, ...state } = station;
  const saved: SavedStation = state;
  return JSON.stringify({ game: GAME, version: SAVE_VERSION, station: saved }, null, 1);
}

/** `newer`: it was saved by a newer version of the game, so this one has to be updated first. */
export type LoadResult = { ok: true; station: Station } | { ok: false; message: string; newer?: true };

/** What a save is refused with when reading it goes wrong in a way no check foresaw. */
export const UNREADABLE = "Part of the save is broken, and the game can't read it.";

/** A file this version is too old to read. */
class NewerError extends SaveError {}

export function loadStation(text: string): LoadResult {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return { ok: false, message: "That isn't a station file: it couldn't be read as JSON." };
  }
  try {
    // A campaign saved in chapter 3 before it existed gets its opening now (#159).
    return { ok: true, station: openingIfMissed(tidyCrew(readFile(file))) };
  } catch (error) {
    // Refused either way: an autosave that threw here would stop the game starting, on every reload.
    return { ok: false, message: error instanceof SaveError ? error.message : UNREADABLE, ...(error instanceof NewerError ? { newer: true } : {}) };
  }
}

/**
 * What two things were called in saves before #322, and their names now: a crew decision's new vehicle, and the crew's
 * launch vehicle.
 */
const FORMER_NEW_VEHICLE = "capsuleId";
const FORMER_CREW_CARRIER = "crew-capsule";

/** Reads a saved crew decision, whichever name its new vehicle was saved under. */
function withNewVehicle(fields: Parameters<typeof shape<Campaign["decisions"][number]>>[0]): Reader<Campaign["decisions"][number]> {
  const read = shape<Campaign["decisions"][number]>(fields);
  return (value, field) => {
    const { [FORMER_NEW_VEHICLE]: former, ...d } = object(value, field);
    return read(former === undefined ? d : { ...d, newVehicleId: former }, field);
  };
}

function readFile(file: unknown): Station {
  const top = object(file, "file");
  if (top.game !== GAME) fail("That isn't a station file from this game.");
  const version = top.version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) fail("That isn't a station file: it has no version.");
  if (version > SAVE_VERSION) throw new NewerError("That file comes from a newer version of the game.");
  const s = object(top.station, "station");

  const modules = array(s.modules, "modules").map((m, i) => readModule(m, i, version < 5));
  // Files before version 4 predate the campaign.
  const campaign = version < 4 ? null : readCampaign(s.campaign);
  const station: Station = {
    orbit: s.orbit === "LEO" || s.orbit === "GEO" ? s.orbit : fail("The station's orbit isn't one the game knows."),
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
      s.abandonedBecause === null || (ABANDON_CAUSES as readonly unknown[]).includes(s.abandonedBecause)
        ? (s.abandonedBecause as Station["abandonedBecause"])
        : fail("Part of the save is broken: abandonedBecause isn't valid."),
    // Saves before pressure and leaks (#155): every module at nominal, no holes.
    pressure: s.pressure === undefined ? {} : record(s.pressure, "pressure", (v, k) => amount(v, `pressure.${k}`)),
    leaks: s.leaks === undefined ? [] : array(s.leaks, "leaks").map((v, i) => readLeak(v, `leaks.${i}`)),
    // Saves before hatches (#154): all open.
    closedHatches: s.closedHatches === undefined ? [] : array(s.closedHatches, "closedHatches").map((v, i) => (typeof v === "string" ? v : fail(`Part of the save is broken: closedHatches.${i} isn't valid.`))),
    // Saves before debris strikes (#158): nothing damaged.
    damaged: s.damaged === undefined ? [] : array(s.damaged, "damaged").map((v, i) => (typeof v === "string" && /^\d+:s?\d+$/.test(v) ? v : fail(`Part of the save is broken: damaged.${i} isn't valid.`))),
    // Saves before fire (#165): nothing burning; and nothing burnt out (#166).
    fires: s.fires === undefined ? [] : array(s.fires, "fires").map((v, i) => readFire(v, `fires.${i}`)),
    burntOut: s.burntOut === undefined ? [] : array(s.burntOut, "burntOut").map((v, i) => wholeNumber(v, `burntOut.${i}`)),
    // Saves before wear (#164): nothing worn.
    wear: s.wear === undefined ? {} : record(s.wear, "wear", (v, k) => (/^\d+:s?\d+$/.test(k) && typeof v === "number" && v >= 0 && v <= 1 ? v : fail(`Part of the save is broken: wear.${k} isn't valid.`))),
    difficulty:
      names(DIFFICULTIES, s.difficulty)
        ? (s.difficulty as Station["difficulty"])
        : fail("Part of the save is broken: its difficulty isn't one the game knows."),
    // Saves before the mission's name and patch (#296): a ready-made one, always the same for the same game.
    mission: s.mission === undefined ? readyMission(campaign?.seed ?? 0) : readMission(s.mission, "mission"),
    data: record(s.data, "data", (v, k) => amount(v, `data.${k}`)),
    downlinked: amount(s.downlinked, "downlinked"),
    dataLost: amount(s.dataLost, "dataLost"),
    // Version 1 files predate challenges.
    challenge: version < 2 ? null : readChallenge(s.challenge),
    campaign,
    history: [],
  };
  const current = version < 6 ? withLongPieces(withTouristShips(station)) : withTouristShips(station);
  checkLayout(current);
  return current;
}

/** Saves before tourists had a ship of their own (#298): theirs were escape vehicles, docked or still waiting. */
function withTouristShips(station: Station): Station {
  const c = station.campaign;
  if (!c) return station;
  const theirs = (hostFor: number | undefined, type: ModuleTypeId) => type === "crew-vehicle" && touristsFor(station, hostFor);
  return {
    ...station,
    modules: station.modules.map((m) => (theirs(m.hostFor, m.type) ? { ...m, type: "tourist-ship" as const } : m)),
    campaign: { ...c, arrivals: c.arrivals.map((a) => (theirs(a.hostFor, a.module) ? { ...a, module: "tourist-ship" as const } : a)) },
  };
}

function readModule(value: unknown, index: number, beforePortsInLine: boolean): PlacedModule {
  const m = object(value, `modules.${index}`);
  const type = m.type;
  if (!names(MODULE_TYPES, type)) fail(`Module ${index + 1} has a module type the game doesn't know.`);
  const moduleType = MODULE_TYPES[type as ModuleTypeId];
  const position = object(m.position, `modules.${index}.position`);
  const rotation = m.rotation;
  if (rotation !== 0 && rotation !== 90 && rotation !== 180 && rotation !== 270) fail(`Module ${index + 1} has a rotation that isn't a quarter turn.`);
  const mounts = (key: "slots" | "hardpoints", count: number, mount: "internal" | "external") => {
    const list = array(m[key], `modules.${index}.${key}`);
    if (list.length !== count) fail(`Module ${index + 1} should have ${count} ${key}, not ${list.length}.`);
    return list.map((e) => {
      if (e === null) return null;
      if (!names(EQUIPMENT_TYPES, e)) fail(`Module ${index + 1} holds equipment the game doesn't know.`);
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
    ...((beforePortsInLine && (moduleType as ModuleType).formerPorts) || (m.formerPorts !== undefined && flag(m.formerPorts, `modules.${index}.formerPorts`)) ? { formerPorts: true as const } : {}),
    slots: mounts("slots", moduleType.slots, "internal"),
    hardpoints: mounts("hardpoints", moduleType.hardpoints.length, "external"),
    ...(m.shortened === undefined ? {} : { shortened: array(m.shortened, `modules.${index}.shortened`).map((v, i) => wholeNumber(v, `modules.${index}.shortened.${i}`)) }),
    crew: wholeNumber(m.crew, `modules.${index}.crew`),
    ...(m.attachment === undefined ? {} : { attachment: readAttachment(m.attachment, `modules.${index}.attachment`) }),
    // A Host contract's payload or visitors' spacecraft (#147); older saves have none.
    ...(m.hostFor === undefined ? {} : { hostFor: wholeNumber(m.hostFor, `modules.${index}.hostFor`) }),
    ...(m.visitors === undefined ? {} : { visitors: wholeNumber(m.visitors, `modules.${index}.visitors`) }),
    // Crew roles (#172); older saves and the sandbox have none.
    ...(m.scientists === undefined ? {} : { scientists: wholeNumber(m.scientists, `modules.${index}.scientists`) }),
    // A Control centre setting (#240).
    ...(m.mode === "boost" || m.mode === "economy" ? { mode: m.mode } : {}),
    // A Centrifuge ring spinning up (#255).
    ...(m.spinUntil === undefined ? {} : { spinUntil: wholeNumber(m.spinUntil, `modules.${index}.spinUntil`) }),
  };
}

function readAttachment(value: unknown, field: string): Attachment {
  const a = object(value, field);
  if (a.stage === "docking") return { stage: "docking", until: wholeNumber(a.until, `${field}.until`), ...(a.ticks === undefined ? {} : { ticks: wholeNumber(a.ticks, `${field}.ticks`) }) };
  if (a.stage === "hook-up") return { stage: "hook-up" };
  return fail(`Part of the save is broken: ${field}.stage isn't valid.`);
}

/**
 * Crew a crew rotation will send home (#212): while its spacecraft docks and the handover runs, old and new
 * crew are both aboard, so for that time there can be more crew than beds.
 */
function rotatingOut(station: Station): number {
  const c = station.campaign;
  if (!c) return 0;
  const docking = c.deliveries.filter((d) => d.rotation).reduce((n, d) => n + (station.modules.find((m) => m.id === d.moduleId)?.crew ?? 0), 0);
  return docking + c.decisions.reduce((n, d) => n + (d.rotation?.crew ?? 0), 0);
}

/** Saves before pieces had a length (E2b, #352): each reaches as far as it does now if there's room, and is shortened if not. */
function withLongPieces(station: Station): Station {
  const long = station.modules.map((m) => m.hardpoints.flatMap((e, i) => (e && lengthOnHardpoint(m, i, e) > 1 ? [i] : [])));
  let now: Station = { ...station, modules: station.modules.map((m, n) => (long[n]!.length > 0 ? { ...m, shortened: long[n]! } : m)) };
  station.modules.forEach((old, n) => {
    for (const index of long[n]!) {
      const fitted = now.modules[n]!;
      const mount = { kind: "hardpoint" as const, index };
      const swap = (m: PlacedModule): Station => ({ ...now, modules: now.modules.map((x, i) => (i === n ? m : x)) });
      const bare = withMount(fitted, mount, null);
      const [, ...further] = roomFor(swap(bare), bare, index, old.hardpoints[index]!, true);
      if (further.every((c) => c.inTheWay === null)) now = swap(withMount(bare, mount, old.hardpoints[index]!));
    }
  });
  return now;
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
    // A spacecraft's length may overlap something in saves from before ships had one (#298): only its cell at the port counts.
    for (const c of heldCells(m)) {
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
  if (crewOf(modules) - rotatingOut(station) > bedsOf(modules)) fail("There are more crew than beds.");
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
        ? c.failedBecause && plain(c.failedBecause, "challenge.failedBecause")
        : fail("Part of the save is broken: challenge.failedBecause isn't text."),
  };
}

const uint32 = checked(wholeNumber, (n) => (n > 0xffffffff ? "is too large" : null));
const points = checked(amount, (n) => (n > CAMPAIGN_ECONOMY.publicInterest.max ? `is above ${CAMPAIGN_ECONOMY.publicInterest.max}` : null));
const unlockId: Reader<UnlockId> = (v, f) => unlockIdOf(v, f);
const moduleType: Reader<ModuleTypeId> = (v, f) => moduleTypeOf(v, f);
type Campaign = CampaignState;

/** One line of an orbit's money (#122). */
const readMoneyLine: Reader<MoneyLine> = shape<MoneyLine>({
  source: oneOf("funding", "payout", "fee", "crew", "modules", "launches", "development", "manoeuvres", "reviews", "grant"),
  amount: finite,
  title: optional(text),
  base: optional(finite),
  fromInterest: optional(finite),
  interest: optional(finite),
});

/**
 * The campaign's saved state, field by field (#110). Each field an older save
 * may lack says what it gets instead, and why.
 */
const CAMPAIGN: Fields<Campaign> = {
  seed: uint32,
  random: uint32,
  money: finite,
  publicInterest: points,
  publicInterestAtOrbitStart: points,
  ledger: list(
    shape<Campaign["ledger"][number]>({ orbit: wholeNumber, funding: amount, operatingCost: amount, publicInterestChange: finite, lines: optional(list(readMoneyLine)) }),
  ),
  moneyThisOrbit: absentAs(list(readMoneyLine), () => []),
  // Campaigns saved before the cargo hold get the starting supplies, and measure water from their next orbit.
  waterAtOrbitStart: (v, f, c) => (c?.cargo === undefined ? 0 : amount(v, f)),
  waterUsedLastOrbit: (v, f, c) => (c?.cargo === undefined || v === null ? null : finite(v, f)),
  cargo: absentAs(readCargoAt, () => ({ ...CAMPAIGN_START.cargo, equipment: {} })),
  // Campaigns saved before launches have none booked.
  launches: absentAs(list(readLaunch), () => []),
  nextLaunchId: absentAs(wholeNumber, () => 1),
  // Campaigns saved before the job queue have none.
  jobs: absentAs(list(readJob), () => []),
  nextJobId: absentAs(wholeNumber, () => 1),
  // Campaigns saved before contracts start with an empty board, redrawn at the next refresh.
  board: absentAs(list(readOffer), () => []),
  nextOfferId: absentAs(wholeNumber, () => 1),
  contracts: absentAs(list(readContractRun), () => []),
  nextContractId: absentAs(wholeNumber, () => 1),
  // Campaigns saved before docking have no arrivals waiting.
  arrivals: absentAs(
    list(
      shape<Campaign["arrivals"][number]>({
        id: wholeNumber,
        module: moduleType,
        crew: optional(wholeNumber),
        // Crew roles (#172); older saves have none.
        scientists: optional(wholeNumber),
        cargo: optional(readCargoAt),
        rotation: flag,
        // Host contracts' visitors and payloads (#147); older saves have none.
        hostFor: optional(wholeNumber),
        visitors: optional(wholeNumber),
        // A kept module to re-berth (#148).
        reberth: flag,
        // The Harvester (#238).
        harvester: flag,
        leavesAt: optional(wholeNumber),
      }),
    ),
    () => [],
  ),
  nextArrivalId: absentAs(wholeNumber, () => 1),
  // Campaigns saved before outcome notices have none to show.
  outcomes: absentAs(
    list(
      shape<Campaign["outcomes"][number]>({
        id: wholeNumber,
        tick: wholeNumber,
        title: text,
        sponsor: text,
        met: absentAs(boolean, () => false),
        reason: (v, f) => (v === null || v === undefined ? null : text(v, f)),
        money: finite,
        publicInterest: finite,
      }),
    ),
    () => [],
  ),
  nextOutcomeId: absentAs(wholeNumber, () => 1),
  // Campaigns saved before crew decisions have none waiting.
  decisions: absentAs(
    list(
      withNewVehicle({
        id: wholeNumber,
        newVehicleId: wholeNumber,
        rotation: optional(shape<NonNullable<Campaign["decisions"][number]["rotation"]>>({ crew: wholeNumber, handoverUntil: wholeNumber, leaving: nullable(wholeNumber), goingHome: optional(list(wholeNumber)) })),
      }),
    ),
    () => [],
  ),
  nextDecisionId: absentAs(wholeNumber, () => 1),
  // Campaigns saved before cargo ships have nothing aboard what's docked.
  deliveries: absentAs(
    list(shape<Campaign["deliveries"][number]>({ moduleId: wholeNumber, cargo: readCargoAt, leavesAt: optional(wholeNumber), rotation: flag, harvester: flag })),
    () => [],
  ),
  // Campaigns saved before chapters and unlocks are in chapter 1 with nothing developed.
  chapter: absentAs(wholeNumber, () => 1),
  chapterStartTick: absentAs(wholeNumber, () => 0),
  milestonesMet: absentAs(list(wholeNumber), () => []),
  record: absentAs(shape<Campaign["record"]>({ launchesArrived: wholeNumber, installs: wholeNumber }), () => ({ launchesArrived: 0, installs: 0 })),
  developing: absentAs(list(shape<Campaign["developing"][number]>({ id: unlockId, readyAt: wholeNumber })), () => []),
  developed: absentAs(list(unlockId), () => []),
  // Campaigns saved before reward choices have no money off.
  discounts: absentAs(list(shape<Campaign["discounts"][number]>({ unlock: unlockId, money: amount })), () => []),
  // Campaigns saved before rewards in kind (#148) have no launch credit and no crew joining.
  launchCredit: absentAs(amount, () => 0),
  crewJoining: absentAs(wholeNumber, () => 0),
  // Campaigns saved before programmes (#149) have none under way.
  programmes: absentAs(list(readProgrammeStep), () => []),
  programmesEnded: absentAs(list(programmeId), () => []),
  // Campaigns saved before controversial work (#150): no sponsor has cooled.
  cooled: absentAs(list(text), () => []),
  // Attitude (#157): none in older saves, and no manoeuvre under way.
  attitude: optional(oneOf("north", "east", "south", "west")),
  manoeuvreUntil: optional(wholeNumber),
  // The threat budget (#158): none in older saves; it starts when strikes can.
  debris: optional(
    shape<NonNullable<Campaign["debris"]>>({
      random: wholeNumber,
      nextAt: optional(wholeNumber),
      held: optional(boolean),
      firstLeakAt: optional(wholeNumber),
      firstLeak: optional(oneOf("leaking", "patched")),
    }),
  ),
  // Wear and failures (#164): none in older saves; they start with chapter 4.
  failures: optional(shape<NonNullable<Campaign["failures"]>>({ random: wholeNumber, serviced: wholeNumber, firesOut: absentAs(wholeNumber, () => 0), firstFireAt: optional(wholeNumber), firstFire: optional(oneOf("burning", "out")) })),
  // Breakthrough programmes (#174): none in older saves; they start with chapter 5.
  breakthrough: optional((v, field) => readBreakthroughs(v, field)),
  // The Escalation and interest held (#176): none in older saves.
  escalation: optional(
    shape<NonNullable<Campaign["escalation"]>>({ bloc: blocId, at: wholeNumber, length: wholeNumber, began: optional(boolean), through: optional(boolean) }),
  ),
  interestHeldSince: optional(wholeNumber),
  // World events (#175): none in older saves; they start with chapter 5.
  world: optional((v, field) => readWorld(v, field)),
  // Rival sponsors strained (#173): none in older saves.
  strained: optional(list(text)),
  // Crew roles (#172): none in older saves; they start with chapter 5.
  roles: optional(shape<NonNullable<Campaign["roles"]>>({ scientists: wholeNumber, chosen: absentAs(boolean, () => false) })),
  // Crew records (#235): none in older saves; each crew member gets a fresh one on loading.
  members: absentAs(list(readMember), () => []),
  nextMemberId: absentAs(wholeNumber, () => 1),
  // Fatigue (#236): none before chapter 6.
  fatigueSince: optional(wholeNumber),
  fatigueNoticed: optional(boolean),
  // Greenhouses (#237): none before chapter 6.
  crops: optional(recordOf(shape<Crop>({ grown: wholeNumber, dry: wholeNumber }))),
  harvests: optional(wholeNumber),
  // Workshops (#239).
  partsMade: optional(amount),
  // The self-sufficient run (#242).
  runSince: optional(wholeNumber),
  // Campaign complete (#243): the peak kept for its record, and the record once it's done.
  peakInterest: optional(amount),
  complete: optional(
    shape<NonNullable<CampaignState["complete"]>>({
      orbits: wholeNumber,
      difficulty: oneOf("easy", "standard", "hard"),
      orbit: optional(oneOf("LEO", "GEO")),
      seed: integer,
      money: finite,
      peakInterest: amount,
      contracts: wholeNumber,
      breakthroughs: list(blocId),
      favoured: list(blocId),
      freePlay: flag,
      // Free play's Ambitions (#252): none in older saves.
      ambitions: optional(list(shape<{ id: AmbitionId; orbit: number }>({ id: ambitionId, orbit: wholeNumber }))),
      freePlayOrbits: optional(wholeNumber),
    }),
  ),
  // Free play's late game (#252): none in older saves; a station in Free play starts it on loading.
  late: optional(
    shape<LateGameState>({
      since: wholeNumber,
      met: list(shape<LateGameState["met"][number]>({ id: ambitionId, tick: wholeNumber })),
      heldSince: optional(recordOf(wholeNumber) as Reader<Partial<Record<AmbitionId, number>>>),
      // The eras (#253): none in a save from before them; they start on loading.
      eras: optional(
        shape<EraState>({
          current: optional(shape<NonNullable<EraState["current"]>>({ id: eraId, at: wholeNumber, bloc: optional(blocId), until: wholeNumber, spoiled: flag })),
          next: shape<EraState["next"]>({ id: eraId, at: wholeNumber, bloc: optional(blocId), announced: flag }),
          drawn: wholeNumber,
          weathered: optional(wholeNumber),
        }),
      ),
      // Firehose's window (#256): none in older saves.
      sent: optional(list(amount)),
    }),
  ),
  // The Harvester (#238): none until it's developed.
  harvester: optional(shape<NonNullable<CampaignState["harvester"]>>({ nextAt: wholeNumber, delivered: wholeNumber })),
  // The Launch stand-down (#168): none in older saves.
  standDown: optional(
    shape<NonNullable<Campaign["standDown"]>>({ at: wholeNumber, length: wholeNumber, began: optional(boolean), through: optional(boolean) }),
  ),
  // The last strike, for its flash (#272): none in older saves.
  lastStrike: optional(
    shape<NonNullable<Campaign["lastStrike"]>>({
      tick: wholeNumber,
      side: oneOf("north", "east", "south", "west"),
      outcome: oneOf("missed", "stopped", "small", "large", "equipment", "glanced"),
      moduleId: optional(wholeNumber),
      hardpoint: optional(wholeNumber),
    }),
  ),
  // The debris crossing (#160): none in older saves.
  crossing: optional(
    shape<NonNullable<Campaign["crossing"]>>({
      at: wholeNumber,
      passesDone: wholeNumber,
      passesScheduled: wholeNumber,
      strikes: list(wholeNumber),
      warned: wholeNumber,
      told: list(wholeNumber),
      sheltered: list(shape<NonNullable<Campaign["crossing"]>["sheltered"][number]>({ from: wholeNumber, to: wholeNumber, crew: wholeNumber })),
      shelterHatches: list(text),
      through: optional(boolean),
    }),
  ),
  // Campaigns saved before sponsor standing: every sponsor is new.
  standing: absentAs(recordOf(wholeNumber), () => ({})),
  // Campaigns saved before contracts rested have none resting.
  resting: absentAs(list(shape<Campaign["resting"][number]>({ contract: text, until: wholeNumber })), () => []),
  // Older saves list met contracts by id: they're all hand-written, so their kind is known.
  completed: absentAs(
    list((v, f) => {
      if (typeof v === "string") {
        const k = contractById(contractIdOf(v, f));
        return { id: k.id, kind: k.kind };
      }
      return shape<Campaign["completed"][number]>({ id: text, kind: oneOf("commercial", "research") })(v, f);
    }),
    () => [],
  ),
  news: list(shape<Campaign["news"][number]>({ tick: wholeNumber, text, change: finite, full: optional(finite) })),
};

/** A generated sponsor's name from before #222, as it is now; undefined if it isn't one. */
function renamedSponsor(seed: number, name: string): string | undefined {
  const [first, ...rest] = name.split(" ");
  const now = names(FORMER_SPONSOR_WORDS, first ?? "") ? FORMER_SPONSOR_WORDS[first ?? ""] : undefined;
  if (!now || knownSponsor(seed, name)) return undefined;
  return now.map((word) => [word, ...rest].join(" ")).find((renamed) => knownSponsor(seed, renamed));
}

/** A save's campaign with its generated sponsors' former names (keys and values alike) renamed (#222). */
function renamingSponsors(value: unknown, seed: number): unknown {
  if (typeof value === "string") return renamedSponsor(seed, value) ?? value;
  if (Array.isArray(value)) return value.map((v) => renamingSponsors(v, seed));
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [renamedSponsor(seed, k) ?? k, renamingSponsors(v, seed)]));
  }
  return value;
}

function readCampaign(value: unknown): CampaignState | null {
  if (value === null) return null;
  const seed = object(value, "campaign").seed;
  const c = shape(CAMPAIGN)(typeof seed === "number" ? renamingSponsors(value, seed) : value, "campaign");
  // Every sponsor a campaign names is one the game could have written (#189).
  const named = [
    ...c.contracts.map((r) => r.contract.sponsor),
    ...c.board.map((o) => o.contract.sponsor),
    ...c.outcomes.map((o) => o.sponsor),
    ...Object.keys(c.standing),
    ...(c.strained ?? []),
  ];
  const unknown = named.find((name) => !knownSponsor(c.seed, name));
  if (unknown !== undefined) fail("Part of the save is broken: it names a sponsor the game doesn't know.");
  return c;
}

function readEquipmentCounts(value: unknown, field: string): Partial<Record<EquipmentTypeId, number>> {
  return record(value, field, (v, k) => {
    if (!names(EQUIPMENT_TYPES, k)) fail(`Part of the save is broken: ${field} lists equipment the game doesn't know.`);
    return wholeNumber(v, `${field}.${k}`);
  });
}

function readCargoAt(value: unknown, field: string): CampaignState["cargo"] {
  const c = object(value, field);
  const equipment = readEquipmentCounts(c.equipment, `${field}.equipment`);
  // Spare parts (#156): none in older saves.
  return {
    food: amount(c.food, `${field}.food`),
    water: amount(c.water, `${field}.water`),
    ...(c.spares === undefined ? {} : { spares: amount(c.spares, `${field}.spares`) }),
    // Extinguishers (#165): none in older saves.
    ...(c.extinguishers === undefined ? {} : { extinguishers: wholeNumber(c.extinguishers, `${field}.extinguishers`) }),
    // Ore (#238): none in older saves.
    ...(c.ore === undefined ? {} : { ore: amount(c.ore, `${field}.ore`) }),
    equipment,
    // Worn pieces in the hold (#230): older saves have none, so every held piece is unworn.
    ...(c.worn === undefined ? {} : { worn: readHeldWear(c.worn, `${field}.worn`) }),
  };
}

/** A piece's wear: a fraction, from unworn (0) to fully worn (1). */
function wearValue(value: unknown, field: string): number {
  return typeof value === "number" && value >= 0 && value <= 1 ? value : fail(`Part of the save is broken: ${field} isn't valid wear.`);
}

function readHeldWear(value: unknown, field: string): NonNullable<CampaignState["cargo"]["worn"]> {
  return record(value, field, (v, k) => {
    if (!names(EQUIPMENT_TYPES, k)) fail(`Part of the save is broken: ${field} lists equipment the game doesn't know.`);
    return array(v, `${field}.${k}`).map((w, i) => wearValue(w, `${field}.${k}[${i}]`));
  }) as NonNullable<CampaignState["cargo"]["worn"]>;
}

function contractIdOf(value: unknown, field: string): ContractId {
  if (typeof value !== "string" || !CONTRACTS.some((c) => c.id === value)) fail(`Part of the save is broken: ${field} isn't a contract the game knows.`);
  return value as ContractId;
}

/**
 * A contract's experiment, field by field, so a field added to `Experiment` and not read here is a type error
 * (#212: the hot steps' `heatKw` was once dropped on load).
 */
const readExperiment: Reader<Experiment> = shape<Experiment>({
  rackHours: amount,
  minC: finite,
  maxC: finite,
  dataGB: amount,
  // Experiments saved before pass marks were their own (#146) pass at EXPERIMENT_PASS.
  pass: optional(amount),
  // A Breakthrough programme's demands (#174), and its hot steps (#200).
  disturbanceAllowed: flag,
  longRun: flag,
  heatKw: optional(amount),
});

/**
 * A contract as saved: in full, or (in saves from before contracts were
 * carried in full) the id of a hand-written one.
 */
function readContract(value: unknown, field: string): Contract {
  if (typeof value === "string") return contractById(contractIdOf(value, field));
  const k = object(value, field);
  const text = (v: unknown, f: string) => (typeof v === "string" && v.length > 0 ? plain(v, `${field}.${f}`) : fail(`Part of the save is broken: ${field}.${f} isn't text.`));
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
  // Contracts saved before kinds of work: an experiment makes it an Experiment contract, otherwise Service.
  const works = ["service", "build", "host", "experiment"] as const;
  const work = k.work === undefined ? (k.experiment === undefined ? "service" : "experiment") : works.find((w) => w === k.work);
  if (!work) fail(`Part of the save is broken: ${field}.work isn't a kind of work the game knows.`);
  return {
    id: text(k.id, "id"),
    kind: k.kind,
    work,
    sponsor: text(k.sponsor, "sponsor"),
    title: text(k.title, "title"),
    brief: text(k.brief, "brief"),
    orbits: wholeNumber(k.orbits, `${field}.orbits`),
    holds,
    goals,
    reward: terms(k.reward, "reward"),
    penalty: terms(k.penalty, "penalty"),
    ...(k.experiment === undefined ? {} : { experiment: readExperiment(k.experiment, `${field}.experiment`) }),
    ...(typeof k.template === "string" ? { template: k.template } : {}),
    ...(k.rewardChoices === undefined
      ? {}
      : { rewardChoices: array(k.rewardChoices, `${field}.rewardChoices`).map((v, i) => readRewardChoice(v, `${field}.rewardChoices.${i}`)) }),
    ...(k.complication === undefined ? {} : { complication: readComplication(k.complication, `${field}.complication`, terms) }),
    ...(flag(k.starter, `${field}.starter`) ? { starter: true as const } : {}),
    ...(k.fromChapter === undefined ? {} : { fromChapter: wholeNumber(k.fromChapter, `${field}.fromChapter`) }),
    ...(k.opens === undefined ? {} : { opens: wholeNumber(k.opens, `${field}.opens`) }),
    // Contracts saved before sponsor tiers (#145) have no tier, bonus or pitch.
    ...(k.tier === undefined
      ? {}
      : { tier: k.tier === "local" || k.tier === "national" || k.tier === "flagship" ? k.tier : fail(`Part of the save is broken: ${field}.tier isn't a tier the game knows.`) }),
    ...(k.bonus === undefined ? {} : { bonus: readBonus(k.bonus, `${field}.bonus`) }),
    ...(k.pitch === undefined ? {} : { pitch: text(k.pitch, "pitch") }),
    // Contracts saved before hosting (#147) host nothing.
    ...(k.host === undefined ? {} : { host: readHost(k.host, `${field}.host`) }),
    // Contracts saved before #149 aren't retainers, rush offers or programme steps.
    ...(k.retainer === undefined ? {} : { retainer: { perOrbit: amount(object(k.retainer, `${field}.retainer`).perOrbit, `${field}.retainer.perOrbit`) } }),
    ...(flag(k.rush, `${field}.rush`) ? { rush: true as const } : {}),
    ...(k.programme === undefined ? {} : { programme: readProgrammeStep(k.programme, `${field}.programme`) }),
    ...(k.breakthrough === undefined ? {} : { breakthrough: readBreakthroughStep(k.breakthrough, `${field}.breakthrough`) }),
    ...(k.controversial === undefined
      ? {}
      : { controversial: { publicInterest: amount(object(k.controversial, `${field}.controversial`).publicInterest, `${field}.controversial.publicInterest`) } }),
  };
}

/** An Ambition's id (#252), or the file is refused. */
function ambitionId(v: unknown, field: string): AmbitionId {
  return typeof v === "string" && AMBITIONS.some((a) => a.id === v) ? (v as AmbitionId) : fail(`Part of the save is broken: ${field} isn't an Ambition the game knows.`);
}

/** An era's id (#253), or the file is refused. */
function eraId(v: unknown, field: string): EraId {
  return typeof v === "string" && ERAS.deck.some((e) => e.id === v) ? (v as EraId) : fail(`Part of the save is broken: ${field} isn't an era the game knows.`);
}

function blocId(v: unknown, field: string): BlocId {
  return names(BLOCS, v) ? (v as BlocId) : fail(`Part of the save is broken: ${field} isn't a bloc the game knows.`);
}

/** A Breakthrough programme's step (#174). */
function readBreakthroughStep(value: unknown, field: string): { bloc: BlocId; step: number } {
  const p = object(value, field);
  const step = wholeNumber(p.step, `${field}.step`);
  if (step >= BREAKTHROUGH.steps.length) fail(`Part of the save is broken: ${field}.step is past the programme's end.`);
  return { bloc: blocId(p.bloc, `${field}.bloc`), step };
}

/** The Breakthrough programmes (#174). */
function readBreakthroughs(value: unknown, field: string): NonNullable<CampaignState["breakthrough"]> {
  const b = object(value, field);
  const rest = b.rest === undefined ? {} : object(b.rest, `${field}.rest`);
  return {
    ...(b.running === undefined ? {} : { running: readBreakthroughStep(b.running, `${field}.running`) }),
    rest: Object.fromEntries(Object.entries(rest).map(([k, v]) => [blocId(k, `${field}.rest`), wholeNumber(v, `${field}.rest.${k}`)])),
    delivered: array(b.delivered ?? [], `${field}.delivered`).map((v, i) => blocId(v, `${field}.delivered.${i}`)),
  };
}

/** World events (#175). */
function readWorld(value: unknown, field: string): NonNullable<CampaignState["world"]> {
  const w = object(value, field);
  const perBloc = (v: unknown, at: string) =>
    Object.fromEntries(Object.entries(v === undefined ? {} : object(v, at)).map(([k, n]) => [blocId(k, at), wholeNumber(n, `${at}.${k}`)]));
  const s = w.scrutiny === undefined ? undefined : object(w.scrutiny, `${field}.scrutiny`);
  return {
    rng: wholeNumber(w.rng, `${field}.rng`),
    quietUntil: wholeNumber(w.quietUntil, `${field}.quietUntil`),
    ...(w.scrutinyAt === undefined ? {} : { scrutinyAt: wholeNumber(w.scrutinyAt, `${field}.scrutinyAt`) }),
    ...(w.scrutinyBloc === undefined ? {} : { scrutinyBloc: blocId(w.scrutinyBloc, `${field}.scrutinyBloc`) }),
    ...(s === undefined ? {} : { scrutiny: { bloc: blocId(s.bloc, `${field}.scrutiny.bloc`), until: wholeNumber(s.until, `${field}.scrutiny.until`), why: text(s.why, `${field}.scrutiny.why`), ...(flag(s.reviewed, `${field}.scrutiny.reviewed`) ? { reviewed: true as const } : {}) } }),
    disinformation: perBloc(w.disinformation, `${field}.disinformation`),
    seen: perBloc(w.seen, `${field}.seen`),
  };
}

function programmeId(v: unknown, field: string): ProgrammeId {
  return names(PROGRAMMES, v) ? (v as ProgrammeId) : fail(`Part of the save is broken: ${field} isn't a programme the game knows.`);
}

/** A programme and its step (#149). */
function readProgrammeStep(value: unknown, field: string): { id: ProgrammeId; step: number } {
  const p = object(value, field);
  const id = programmeId(p.id, `${field}.id`);
  const step = wholeNumber(p.step, `${field}.step`);
  if (step >= PROGRAMMES[id].steps.length) fail(`Part of the save is broken: ${field}.step is past the programme's end.`);
  return { id, step };
}

/** What a Host contract brings: a payload, or visitors with a wish (#147). */
function readHost(value: unknown, field: string): HostTerms {
  const h = object(value, field);
  const stay = wholeNumber(h.stay, `${field}.stay`);
  if (h.kind === "payload") {
    if (h.module !== undefined && h.module !== "large-payload") fail(`Part of the save is broken: ${field}.module isn't a payload the game knows.`);
    return { kind: "payload", stay, ...(h.module === "large-payload" ? { module: "large-payload" as const } : {}) };
  }
  if (h.kind === "visitors") {
    return {
      kind: "visitors",
      stay,
      visitors: wholeNumber(h.visitors, `${field}.visitors`),
      ...(h.wish === undefined ? {} : { wish: readHold(h.wish, `${field}.wish`) }),
      ...(h.tourism === true ? { tourism: true as const } : {}),
    };
  }
  return fail(`Part of the save is broken: ${field}.kind isn't something to host the game knows.`);
}

/** A leaning's bonus on a contract (#145). */
function readBonus(value: unknown, field: string): NonNullable<Contract["bonus"]> {
  const b = object(value, field);
  if (b.for !== "speed" && b.for !== "quality" && b.for !== "reliability") fail(`Part of the save is broken: ${field}.for isn't valid.`);
  return { for: b.for, money: amount(b.money, `${field}.money`), publicInterest: amount(b.publicInterest, `${field}.publicInterest`) };
}

/** A contract's hold, of any kind the game knows. */
function readHold(value: unknown, field: string): Hold {
  const h = object(value, field);
  if (!isHoldKind(h.kind)) return fail(`Part of the save is broken: ${field} isn't a hold the game knows.`);
  const hold: Record<string, unknown> = { kind: h.kind };
  for (const [name, type] of Object.entries(holdFields(h.kind))) {
    const at = `${field}.${name}`;
    const v = h[name];
    if (type === "whole") hold[name] = wholeNumber(v, at);
    else if (type === "number") hold[name] = finite(v, at);
    else if (type === "module") hold[name] = moduleTypeOf(v, at);
    else if (names(EQUIPMENT_TYPES, v)) hold[name] = v;
    else fail(`Part of the save is broken: ${at} isn't known.`);
  }
  return hold as Hold;
}

function readComplication(
  value: unknown,
  field: string,
  terms: (v: unknown, f: string) => { money: number; publicInterest: number },
): Complication {
  const c = object(value, field);
  if (c.kind !== "extension" && c.kind !== "tighter" && c.kind !== "addon") fail(`Part of the save is broken: ${field}.kind isn't a complication the game knows.`);
  const hold = c.hold === undefined ? undefined : readHold(c.hold, `${field}.hold`);
  return {
    kind: c.kind,
    at: amount(c.at, `${field}.at`),
    text: text(c.text, `${field}.text`),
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
  if (r.kind === "supplies") return { kind: "supplies", food: amount(r.food, `${field}.food`), water: amount(r.water, `${field}.water`) };
  if (r.kind === "launch") return { kind: "launch", credit: amount(r.credit, `${field}.credit`) };
  if (r.kind === "crew") return { kind: "crew" };
  if (r.kind === "prototype") {
    if (!names(EQUIPMENT_TYPES, r.equipment)) fail(`Part of the save is broken: ${field}.equipment isn't known.`);
    return { kind: "prototype", equipment: r.equipment as EquipmentTypeId, money: amount(r.money, `${field}.money`) };
  }
  if (r.kind === "module") return { kind: "module", module: moduleTypeOf(r.module, `${field}.module`), money: amount(r.money, `${field}.money`) };
  return fail(`Part of the save is broken: ${field} isn't a reward the game knows.`);
}

function readOffer(value: unknown, field: string): Offer {
  const o = object(value, field);
  return {
    offerId: wholeNumber(o.offerId, `${field}.offerId`),
    contract: readContract(o.contract, `${field}.contract`),
    ...(flag(o.teaser, `${field}.teaser`) ? { teaser: true as const } : {}),
    ...(o.withdrawAt === undefined ? {} : { withdrawAt: wholeNumber(o.withdrawAt, `${field}.withdrawAt`) }),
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
    ...(flag(r.lapsed, `${field}.lapsed`) ? { lapsed: true as const } : {}),
    ...(r.host === undefined ? {} : { host: readHostRun(r.host, `${field}.host`) }),
    ...(r.retainer === undefined ? {} : { retainer: { lapses: wholeNumber(object(r.retainer, `${field}.retainer`).lapses, `${field}.retainer.lapses`) } }),
  };
}

/** A Host contract's visitors or payload on their way, waiting or staying (#147). */
function readHostRun(value: unknown, field: string): HostRun {
  const h = object(value, field);
  return {
    arrives: wholeNumber(h.arrives, `${field}.arrives`),
    stayed: wholeNumber(h.stayed, `${field}.stayed`),
    ...(flag(h.arrived, `${field}.arrived`) ? { arrived: true as const } : {}),
    ...(h.heldBy === undefined ? {} : { heldBy: oneOf(...LAUNCH_HOLDS)(h.heldBy, `${field}.heldBy`) }),
  };
}

/** A passed experiment's results on their way (#220). Older saves kept only when it passed: its results start again. */
function readSending(e: Record<string, unknown>, field: string): ExperimentRun["sending"] {
  if (e.sending === undefined) return e.downlinkedAtFinish === undefined || e.downlinkedAtFinish === null ? null : { lab: -1, sent: 0 };
  if (e.sending === null) return null;
  const s = object(e.sending, `${field}.sending`);
  return { lab: Number.isInteger(s.lab) ? (s.lab as number) : wholeNumber(s.lab, `${field}.sending.lab`), sent: amount(s.sent, `${field}.sending.sent`) };
}

function readExperimentRun(value: unknown, field: string): ExperimentRun {
  const e = object(value, field);
  const rack = e.rack === null ? null : object(e.rack, `${field}.rack`);
  return {
    rack: rack === null ? null : { moduleId: wholeNumber(rack.moduleId, `${field}.rack.moduleId`), slot: wholeNumber(rack.slot, `${field}.rack.slot`) },
    runTicks: wholeNumber(e.runTicks, `${field}.runTicks`),
    goodTicks: wholeNumber(e.goodTicks, `${field}.goodTicks`),
    progressTicks: amount(e.progressTicks, `${field}.progressTicks`),
    sending: readSending(e, field),
  };
}

/** Every kind of job a save can hold. TypeScript refuses this table if a kind is left out, so a new job can't be forgotten in saves. */
const JOB_KINDS: Record<Job["kind"], true> = {
  install: true,
  removal: true,
  "hook-up": true,
  unload: true,
  "find-leak": true,
  patch: true,
  repair: true,
  service: true,
  "fight-fire": true,
  refit: true,
  review: true,
  "make-extinguisher": true,
};

function readJob(value: unknown, field: string): Job {
  const j = object(value, field);
  const kind = j.kind;
  if (!names(JOB_KINDS, kind)) fail(`Part of the save is broken: ${field}.kind isn't a job the game knows.`);
  const base = {
    id: wholeNumber(j.id, `${field}.id`),
    kind,
    moduleId: wholeNumber(j.moduleId, `${field}.moduleId`),
    progress: amount(j.progress, `${field}.progress`),
    ...(j.method === "arm" ? { method: "arm" as const } : {}),
  };
  if (kind === "hook-up" || kind === "unload" || kind === "find-leak") return { ...base, duration: wholeNumber(j.duration, `${field}.duration`) };
  // Fight fire keeps the extinguishers it took (#165).
  if (kind === "fight-fire") return { ...base, duration: wholeNumber(j.duration, `${field}.duration`), extinguishers: wholeNumber(j.extinguishers, `${field}.extinguishers`) };
  // A review keeps the fee it took (#201).
  if (kind === "review") return { ...base, duration: wholeNumber(j.duration, `${field}.duration`), money: amount(j.money, `${field}.money`) };
  // A patch, a refit or an extinguisher being made keeps the spares it took (#156, #166, #239).
  if (kind === "patch" || kind === "refit" || kind === "make-extinguisher") return { ...base, duration: wholeNumber(j.duration, `${field}.duration`), spares: amount(j.spares, `${field}.spares`) };
  if (!names(EQUIPMENT_TYPES, j.equipment)) fail(`Part of the save is broken: ${field}.equipment isn't known.`);
  // The wear of a piece taken from the hold (#230).
  const held = j.wear === undefined ? {} : { wear: wearValue(j.wear, `${field}.wear`) };
  // A service in the hold (#230): no mount, the piece it took and its spares.
  if (kind === "service" && j.mount === undefined) {
    return { ...base, equipment: j.equipment as EquipmentTypeId, duration: wholeNumber(j.duration, `${field}.duration`), spares: amount(j.spares, `${field}.spares`), ...held };
  }
  const mount = object(j.mount, `${field}.mount`);
  if (mount.kind !== "slot" && mount.kind !== "hardpoint") fail(`Part of the save is broken: ${field}.mount isn't a slot or hardpoint.`);
  return {
    ...base,
    mount: { kind: mount.kind, index: wholeNumber(mount.index, `${field}.mount.index`) },
    equipment: j.equipment as EquipmentTypeId,
    // Jobs saved before durations were stored are inside work.
    duration: j.duration === undefined ? JOB_TICKS[kind] : wholeNumber(j.duration, `${field}.duration`),
    // A repair or service keeps the spares it took (#158, #164).
    ...(kind === "repair" || kind === "service" ? { spares: amount(j.spares, `${field}.spares`) } : {}),
    ...(kind === "install" ? held : {}),
  };
}

function unlockIdOf(value: unknown, field: string): UnlockId {
  if (!names(UNLOCKS, value)) fail(`Part of the save is broken: ${field} isn't an unlock the game knows.`);
  return value as UnlockId;
}

function moduleTypeOf(value: unknown, field: string): ModuleTypeId {
  if (!names(MODULE_TYPES, value)) fail(`Part of the save is broken: ${field} isn't a module the game knows.`);
  return value as ModuleTypeId;
}

function readLaunch(value: unknown, field: string): LaunchOrder {
  const l = object(value, field);
  const vehicle = l.vehicle === FORMER_CREW_CARRIER ? "crew-carrier" : l.vehicle;
  if (!names(LAUNCH_VEHICLES, vehicle)) fail(`Part of the save is broken: ${field}.vehicle isn't a launch vehicle.`);
  const m = object(l.manifest, `${field}.manifest`);
  return {
    id: wholeNumber(l.id, `${field}.id`),
    vehicle: vehicle as LaunchVehicleId,
    window: wholeNumber(l.window, `${field}.window`),
    manifest: {
      equipment: readEquipmentCounts(m.equipment, `${field}.manifest.equipment`),
      food: amount(m.food, `${field}.manifest.food`),
      water: amount(m.water, `${field}.manifest.water`),
      ...(m.spares === undefined ? {} : { spares: amount(m.spares, `${field}.manifest.spares`) }),
      ...(m.extinguishers === undefined ? {} : { extinguishers: wholeNumber(m.extinguishers, `${field}.manifest.extinguishers`) }),
      ...(m.module === undefined ? {} : { module: moduleTypeOf(m.module, `${field}.manifest.module`) }),
      ...(m.crew === undefined ? {} : { crew: wholeNumber(m.crew, `${field}.manifest.crew`) }),
      ...(m.scientists === undefined ? {} : { scientists: wholeNumber(m.scientists, `${field}.manifest.scientists`) }),
      ...(flag(m.rotation, `${field}.manifest.rotation`) ? { rotation: true } : {}),
    },
    paid: amount(l.paid, `${field}.paid`),
    ...(l.booked === undefined ? {} : { booked: wholeNumber(l.booked, `${field}.booked`) }),
    ...(l.credit === undefined ? {} : { credit: amount(l.credit, `${field}.credit`) }),
    ...(flag(l.scrubbed, `${field}.scrubbed`) ? { scrubbed: true } : {}),
  };
}

function readMember(value: unknown, field: string): CrewMember {
  const p = object(value, field);
  const role = p.role;
  if (role !== undefined && role !== "scientist" && role !== "engineer") fail(`Part of the save is broken: ${field}.role isn't a crew role.`);
  return {
    id: wholeNumber(p.id, `${field}.id`),
    ...(role === undefined ? {} : { role }),
    arrived: wholeNumber(p.arrived, `${field}.arrived`),
    moduleId: wholeNumber(p.moduleId, `${field}.moduleId`),
    // Rest from exercise (#254): none in older saves.
    ...(p.rest === undefined ? {} : { rest: amount(p.rest, `${field}.rest`) }),
    // Recovering in a Centrifuge ring (#255).
    ...(p.recovering === true ? { recovering: true as const } : {}),
  };
}

function readLeak(value: unknown, field: string): Leak {
  const l = object(value, field);
  const size = l.size === "small" || l.size === "large" ? l.size : fail(`Part of the save is broken: ${field}.size isn't valid.`);
  // Leaks saved before #272 don't say which side they're on.
  const side = l.side === undefined ? undefined : oneOf("north", "east", "south", "west")(l.side, `${field}.side`);
  return { moduleId: wholeNumber(l.moduleId, `${field}.moduleId`), size, found: l.found === undefined ? size === "large" : boolean(l.found, `${field}.found`), ...(side ? { side } : {}) };
}

function readFire(value: unknown, field: string): Fire {
  const f = object(value, field);
  if (f.size !== "small" && f.size !== "large") fail(`Part of the save is broken: ${field}.size isn't valid.`);
  return {
    moduleId: wholeNumber(f.moduleId, `${field}.moduleId`),
    size: f.size,
    since: wholeNumber(f.since, `${field}.since`),
    ...(f.sealedSince === undefined ? {} : { sealedSince: wholeNumber(f.sealedSince, `${field}.sealedSince`) }),
  };
}

function readAir(value: unknown, field: string): Air {
  const a = object(value, field);
  // Smoke (#165): none in older saves.
  return { o2: amount(a.o2, `${field}.o2`), co2: amount(a.co2, `${field}.co2`), ...(a.smoke === undefined ? {} : { smoke: amount(a.smoke, `${field}.smoke`) }) };
}
