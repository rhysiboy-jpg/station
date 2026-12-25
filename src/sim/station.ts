import { DIFFICULTIES, MODULE_TYPES, type ChallengeId, type Difficulty, type EquipmentTypeId, type OrbitType, type ModuleType, type Side } from "./content";
import type { CampaignState } from "./campaign";
import type { Placement } from "./geometry";
import { remembered } from "./memo";
import { readyMission, type MissionPatch } from "./mission";

export type { OrbitType } from "./content";

export type ModuleId = number;

/**
 * A module still joining the station (campaign): docking, it joins nothing;
 * docked but waiting for its hook-up spacewalk, only air passes its hatch. It docks until a tick; `ticks` is its full length when
 * it isn't DOCKING_TICKS, as a slower re-berth (#223).
 */
export type Attachment = { stage: "docking"; until: number; ticks?: number } | { stage: "hook-up" };

export interface PlacedModule extends Placement {
  id: ModuleId;
  /** Equipment in each internal slot, in the module type's slot order. */
  slots: (EquipmentTypeId | null)[];
  /** Equipment on each hardpoint, in the module type's hardpoint order. */
  hardpoints: (EquipmentTypeId | null)[];
  /**
   * Hardpoints whose piece takes only the cell it faces, though its type is longer (E2b): fitted before pieces had a
   * length (#352), where there was no room for it. Absent if there are none.
   */
  shortened?: number[];
  /** Crew assigned here. A build choice, so it lives with the layout and undoes with it. */
  crew: number;
  /** Absent once fully joined. */
  attachment?: Attachment;
  /** The running contract it's here for, if it's a Host contract's payload or visitors' spacecraft (#147). */
  hostFor?: number;
  /** Visitors aboard: people who aren't crew. They need beds, air, food and water, but do no jobs (#147). */
  visitors?: number;
  /** How many of its crew are scientists (#172), from chapter 5; the rest are engineers. Never more than its crew. */
  scientists?: number;
  /** Boost or Economy, set through a Control centre (#240); absent for Normal. */
  mode?: "boost" | "economy";
  /** A Centrifuge ring's spin-up (#255, R31): the tick it's done. Its beds don't count until then. Absent once spun up. */
  spinUntil?: number;
}

/** A challenge in progress or finished on this station. */
export interface ChallengeRun {
  id: ChallengeId;
  startTick: number;
  /** GB already sent when it began, so goals count only what comes after. */
  downlinkedAtStart: number;
  /** Ticks each hold has currently been unmet in a row. */
  lapses: number[];
  outcome: "running" | "won" | "failed";
  endedTick: number | null;
  failedBecause: string | null;
}

/** A module's atmosphere, in kg of each gas. */
export interface Air {
  o2: number;
  co2: number;
  /** Smoke from a Fire (#165), kg; none if absent. */
  smoke?: number;
}

/** What can drive the crew out of the last module they had to leave: a reading gone red, or no room fit to hold them. The one list of them. */
export const ABANDON_CAUSES = ["temperature", "o2", "co2", "pressure", "water", "food", "room", "smoke"] as const;

/** A hole in a Module letting its air out (#155). */
export interface Leak {
  moduleId: ModuleId;
  size: "small" | "large";
  /** Whether crew know which module it's in (#156): a large one is heard at once; a small one must be found. */
  found: boolean;
  /** The side a strike holed it on (#272), for drawing the hole; no rule reads it. Absent if no strike made it. */
  side?: Side;
}
export type AbandonCause = (typeof ABANDON_CAUSES)[number];

/** A Fire burning in a Module (#165). */
export interface Fire {
  moduleId: ModuleId;
  size: "small" | "large";
  /** The tick it reached its size. */
  since: number;
  /** The tick its module was sealed off behind its hatches (#166), while it is. */
  sealedSince?: number;
}

export interface Station {
  orbit: OrbitType;
  /** Ticks run since the station was created. */
  tick: number;
  modules: PlacedModule[];
  nextModuleId: ModuleId;
  /** Charge in each battery, in kWh, keyed by module and slot. */
  batteries: Record<string, number>;
  /**
   * How many of each module's loads ran last tick, in run order (systems, then
   * equipment by tier). Shedding drops loads from the end; restarting beyond
   * this needs sunlight alone or full batteries (ADR 0004). Missing means
   * nothing has been shed.
   */
  powerLoadsRunning: Record<ModuleId, number>;
  // Running state keyed by module, like batteries, so undoing a build change
  // doesn't rewind time. A module with no entry is fresh: fresh air, full
  // tank, at the set point.
  /** Each pressurised module's air. */
  air: Record<ModuleId, Air>;
  /** Water in each module's tank, in kg. */
  water: Record<ModuleId, number>;
  /** Each module's temperature, in °C. */
  temperature: Record<ModuleId, number>;
  /** GB held in each data storage unit, keyed by module and slot. */
  data: Record<string, number>;
  /** GB sent to Earth since the station was created. */
  downlinked: number;
  /** GB made that had nowhere to go. */
  dataLost: number;
  /** The challenge being played, or null for free play. */
  challenge: ChallengeRun | null;
  /** Ticks each module has spent in red on a condition that counts towards going offline. */
  redTicks: Record<ModuleId, number>;
  /** Modules that are offline: they make, use and hold nothing until they recover. */
  offline: ModuleId[];
  /** Everyone has left. The only game over. */
  abandoned: boolean;
  /** What drove the crew out of the last module they had to leave, once abandoned. */
  abandonedBecause: AbandonCause | null;
  /** Air pressure in each pressurised module below nominal, in kPa (#155); a module not listed is at nominal. */
  pressure: Record<ModuleId, number>;
  /** Holes letting air out (#155). */
  leaks: Leak[];
  /** Hatches the player has closed (#154), by their connection's name: no air or crew passes them. */
  closedHatches: string[];
  /**
   * Equipment Damaged by Debris strikes (#158) or failures (#164), by mount
   * (a hardpoint "module:index", a slot "module:sindex"): it does nothing until repaired.
   */
  damaged: string[];
  /** Fires burning (#165), at most one per module. */
  fires: Fire[];
  /** Modules Burnt out by a starved fire (#166): offline, until a Refit. */
  burntOut: ModuleId[];
  /** Each piece of equipment's Wear (#164), 0 to 1, by mount as `damaged` is; a piece not listed has none. */
  wear: Record<string, number>;
  difficulty: Difficulty;
  /** The mission's name and patch (#296): for looks, and read by no rule. */
  mission: MissionPatch;
  /** Campaign state, or null in the sandbox. */
  campaign: CampaignState | null;
  /** Earlier module layouts, most recent last, for undo. */
  history: PlacedModule[][];
}

export function createStation(): Station {
  return {
    orbit: "LEO",
    tick: 0,
    modules: [newModule(1, { type: "core-node", position: { x: 0, y: 0 }, rotation: 0 })],
    nextModuleId: 2,
    batteries: {},
    powerLoadsRunning: {},
    air: {},
    water: {},
    temperature: {},
    data: {},
    downlinked: 0,
    dataLost: 0,
    challenge: null,
    redTicks: {},
    offline: [],
    abandoned: false,
    abandonedBecause: null,
    pressure: {},
    leaks: [],
    closedHatches: [],
    damaged: [],
    wear: {},
    fires: [],
    burntOut: [],
    difficulty: "standard",
    mission: readyMission(0),
    campaign: null,
    history: [],
  };
}

/** The module with this id. Ids come from the station itself, so a miss is a bug. */
const modulesById = remembered((modules: PlacedModule[]) => new Map(modules.map((m) => [m.id, m])));

export function moduleById(station: Station, id: ModuleId): PlacedModule {
  const module = modulesById(station.modules).get(id);
  if (!module) throw new Error(`no module ${id}`);
  return module;
}

export const isOffline = (station: Station, id: ModuleId) => station.offline.includes(id);

/** Whether an offline module still carries resources through, by the station's difficulty. */
export const offlineCutsNetworks = (station: Station) => DIFFICULTIES[station.difficulty].offlineCutsNetworks;

export const crewOf = (modules: PlacedModule[]) => modules.reduce((sum, m) => sum + m.crew, 0);
export const bedsOf = (modules: PlacedModule[]) => modules.reduce((sum, m) => sum + (m.spinUntil === undefined ? MODULE_TYPES[m.type].beds : 0), 0);
/** Visitors aboard (#147): they sleep, breathe, eat and drink, but aren't crew. */
export const visitorsOf = (modules: PlacedModule[]) => modules.reduce((sum, m) => sum + (m.visitors ?? 0), 0);
/** Everyone aboard who needs a bed, air, food and water: crew and visitors. */
export const peopleOf = (modules: PlacedModule[]) => crewOf(modules) + visitorsOf(modules);
/** Whether anyone is aboard a module, crew or visitors (#218). */
export const occupied = (m: PlacedModule) => m.crew + (m.visitors ?? 0) > 0;
/**
 * The crew's escape seats (#218): every escape vehicle's seats but a visitors' spacecraft's, which leaves with them.
 * The one count the crew cap, the send-home choice and the launch planner use.
 */
export const escapeSeatsOf = (modules: PlacedModule[]) => modules.reduce((sum, m) => sum + (m.hostFor === undefined ? MODULE_TYPES[m.type].seats : 0), 0);
/** Whether a module is one of the crew's own Escape vehicles: not a visitors' spacecraft, which leaves with them (#218). */
export const isEscapeVehicle = (m: PlacedModule): boolean => m.type === "crew-vehicle" && m.hostFor === undefined;
/** ...and has docked. */
export const dockedEscapeVehicle = (m: PlacedModule): boolean => isEscapeVehicle(m) && !m.attachment;
/** Whether the station has a lab, or one is on its way: docking, waiting to dock, or on a launch. */
export const hasOrGetsLab = (station: Station): boolean =>
  station.modules.some((m) => m.type === "lab") ||
  (station.campaign?.arrivals.some((a) => a.module === "lab") ?? false) ||
  (station.campaign?.launches.some((l) => l.manifest.module === "lab") ?? false);

/** How many more crew a module has room for (#218): none in a visitors' spacecraft or a payload, and visitors take room. */
export const crewRoomOf = (m: PlacedModule, crew = m.crew) => (m.hostFor === undefined && m.spinUntil === undefined ? Math.max(0, MODULE_TYPES[m.type].maxCrew - crew - (m.visitors ?? 0)) : 0);

/** A freshly built module with all its mounts empty. */
export function newModule(id: ModuleId, placement: Placement): PlacedModule {
  const type = MODULE_TYPES[placement.type];
  return {
    id,
    ...placement,
    // Built-in equipment (#237, E12) fills the first slots.
    slots: Array.from({ length: type.slots }, (_, i) => (type as ModuleType).builtIn?.[i] ?? null),
    hardpoints: type.hardpoints.map(() => null),
    crew: 0,
  };
}
