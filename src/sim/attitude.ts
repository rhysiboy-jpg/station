// Attitude and Shielding (#157). The station flies with one of its four sides
// forward, into most Debris strikes. Each module face is front, flank or rear
// for an attitude, and open if nothing of the station stands beyond it on that
// side (a strike from there can reach it). Shielding on a hardpoint covers the
// whole face it's on. The player picks the attitude when chapter 3 opens;
// changing it later is a manoeuvre that costs money and an orbit with no
// launches or dockings.
import { ATTITUDE, CAMPAIGN_ECONOMY, EQUIPMENT_TYPES, isSpacecraft, type EquipmentType, type Side } from "./content";
import { hardpointsOf } from "./equipment";
import { footprintOf, hardpointPositionsOf, heldCells } from "./geometry";
import { moneyMoved } from "./money";
import type { ModuleId, PlacedModule, Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";
import { rememberedBy } from "./memo";

export type Attitude = Side;
export type Facing = "front" | "flank" | "rear";

export const ATTITUDES: Attitude[] = ["north", "east", "south", "west"];

const OPPOSITE: Record<Side, Side> = { north: "south", south: "north", east: "west", west: "east" };
const STEP: Record<Side, [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };

/** Which way a side of the station faces for an attitude. */
export const facingOf = (side: Side, attitude: Attitude): Facing => (side === attitude ? "front" : side === OPPOSITE[attitude] ? "rear" : "flank");

/** One face of a module: which way it faces, whether a strike can reach it, and whether it's shielded. */
export interface FaceExposure {
  moduleId: ModuleId;
  side: Side;
  facing: Facing;
  /** Nothing of the station stands beyond at least one cell of it on that side. */
  open: boolean;
  /** Shielding is fitted on a hardpoint on this face. */
  shielded: boolean;
  /** This face has a hardpoint, so shielding could go on it. */
  shieldable: boolean;
}

/** A module's exposure: the worst way an open, unshielded face of it faces, or "covered". */
export interface ModuleExposure {
  moduleId: ModuleId;
  exposure: Facing | "covered";
  faces: FaceExposure[];
}

/** Modules strikes can hit: everything but visiting spacecraft, which come and go. */
export const exposedModules = (station: Station): PlacedModule[] => station.modules.filter((m) => !isSpacecraft(m.type));

/** Every face of every module that strikes can hit, for an attitude: worked out once per station and attitude (#228). */
export function facesOf(station: Station, attitude: Attitude): FaceExposure[] {
  return facesKept(station, attitude, () => facesFor(station, attitude));
}
const facesKept = rememberedBy<Station, FaceExposure[]>();

function facesFor(station: Station, attitude: Attitude): FaceExposure[] {
  // Visiting spacecraft (cargo ships, visitors' spacecraft and payloads) come and go, so they never shape the front
  // (#219); the station's own escape vehicles stay, and do, by their cell at the port: a spacecraft's length (#298)
  // is no cover from debris.
  const exposed = exposedModules(station);
  const visiting = (m: PlacedModule) => isSpacecraft(m.type) && !(m.type === "crew-vehicle" && m.hostFor === undefined);
  const owner = new Map<string, ModuleId>();
  for (const m of station.modules) if (!visiting(m)) for (const c of heldCells(m)) owner.set(`${c.x},${c.y}`, m.id);
  const cells = [...owner.keys()].map((k) => k.split(",").map(Number) as [number, number]);
  const blockedBeyond = (x: number, y: number, side: Side, self: ModuleId): boolean => {
    const [dx, dy] = STEP[side];
    // Any other module's cell further along that line.
    return cells.some(([cx, cy]) => {
      if (owner.get(`${cx},${cy}`) === self) return false;
      if (dx === 0) return cx === x && (cy - y) * dy > 0;
      return cy === y && (cx - x) * dx > 0;
    });
  };
  return exposed.flatMap((m) => {
    const footprint = footprintOf(m);
    const mine = new Set(footprint.map((c) => `${c.x},${c.y}`));
    const hardpoints = hardpointPositionsOf(m);
    // A hardpoint blocked by an attached module (#219), or facing into a docking approach (#298), can never take shielding.
    const states = hardpointsOf(station, m);
    return (["north", "east", "south", "west"] as Side[]).map((side): FaceExposure => {
      const [dx, dy] = STEP[side];
      // The cells on this face: those with nothing of the module beyond them on that side.
      const edge = footprint.filter((c) => !mine.has(`${c.x + dx},${c.y + dy}`));
      const onFace = hardpoints.map((h, index) => ({ h, index })).filter(({ h }) => h.side === side);
      const shielded = onFace.some(({ index }) => {
        const id = m.hardpoints[index];
        return id !== null && id !== undefined && (EQUIPMENT_TYPES[id] as EquipmentType).shields !== undefined;
      });
      return {
        moduleId: m.id,
        side,
        facing: facingOf(side, attitude),
        open: edge.some((c) => !blockedBeyond(c.x, c.y, side, m.id)),
        shielded,
        shieldable: onFace.some(({ index }) => !states[index]?.blocked && !states[index]?.approach),
      };
    });
  });
}

const WORST: Facing[] = ["front", "flank", "rear"];

/** Each module's exposure for an attitude, for the preview: its worst open, unshielded face. */
export function exposureOf(station: Station, attitude: Attitude): ModuleExposure[] {
  const faces = facesOf(station, attitude);
  return exposedModules(station).map((m) => {
    const own = faces.filter((f) => f.moduleId === m.id);
    const exposure = WORST.find((facing) => own.some((f) => f.facing === facing && f.open && !f.shielded)) ?? "covered";
    return { moduleId: m.id, exposure, faces: own };
  });
}

/**
 * The open front faces at the station's attitude: how many there are, how
 * many can take shielding (have a hardpoint), and how many have it. `all` is
 * every one that can take shielding having it, and at least one. Null with no
 * attitude yet.
 */
export function frontShielding(station: Station): { open: number; shieldable: number; shielded: number; all: boolean } | null {
  const attitude = station.campaign?.attitude;
  if (!attitude) return null;
  const front = facesOf(station, attitude).filter((f) => f.facing === "front" && f.open);
  const shieldable = front.filter((f) => f.shieldable).length;
  const shielded = front.filter((f) => f.shielded).length;
  return { open: front.length, shieldable, shielded, all: shielded === shieldable };
}

/** Whether the station is turning to a new attitude now: no launches or dockings until it's done. */
export const manoeuvring = (station: Station): boolean => (station.campaign?.manoeuvreUntil ?? -1) > station.tick;

export type AttitudeRejection = "sandbox" | "too-early" | "same-attitude" | "manoeuvring" | "launch-during-manoeuvre" | "in-debt" | "no-money";

type Result = { ok: true; station: Station } | { ok: false; reason: AttitudeRejection; message: string };
const refuse = (reason: AttitudeRejection, message: string): Result => ({ ok: false, reason, message });

/** Set the attitude: free the first time (when chapter 3 opens), then a paid manoeuvre taking an orbit. */
export function setAttitude(station: Station, attitude: Attitude): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Attitude is part of the campaign.");
  if (c.chapter < ATTITUDE.fromChapter) return refuse("too-early", `The station's attitude matters from chapter ${ATTITUDE.fromChapter}, when debris starts to hit.`);
  if (c.attitude === attitude) return refuse("same-attitude", `The ${attitude} side already faces forward.`);
  if (c.attitude === undefined) {
    return { ok: true, station: { ...station, campaign: { ...c, attitude, news: [...c.news, { tick: station.tick, text: `The station flies with its ${attitude} side forward.`, change: 0 }].slice(-CAMPAIGN_ECONOMY.newsKept) } } };
  }
  if (manoeuvring(station)) return refuse("manoeuvring", "The station is already turning.");
  const until = station.tick + ATTITUDE.manoeuvreOrbits * TICKS_PER_ORBIT;
  if (c.launches.some((l) => l.window > station.tick && l.window < until)) {
    return refuse("launch-during-manoeuvre", "A launch lifts off during the turn: move or cancel it first.");
  }
  if (c.money < 0) return refuse("in-debt", "You're in debt: the station can't turn until money is back above zero.");
  if (ATTITUDE.changePrice > c.money) return refuse("no-money", `Turning the station costs $${ATTITUDE.changePrice.toFixed(1)}M, and you have $${c.money.toFixed(1)}M.`);
  return {
    ok: true,
    station: {
      ...station,
      campaign: {
        ...moneyMoved(c, { source: "manoeuvres", amount: -ATTITUDE.changePrice, title: `${attitude} side forward` }),
        attitude,
        manoeuvreUntil: until,
        news: [...c.news, { tick: station.tick, text: `The station is turning its ${attitude} side forward. No launches or dockings until it's done, in an orbit.`, change: 0 }].slice(-CAMPAIGN_ECONOMY.newsKept),
      },
    },
  };
}
