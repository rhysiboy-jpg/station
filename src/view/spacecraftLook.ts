// How a spacecraft looks and where it is, in the Illustrated look (#271): its
// kind, its size, whose patch it carries, who is aboard, and its way in to its
// docking port and off again. Spacecraft are closed hulls: there's nothing to
// manage inside one, so what matters shows outside. Pure: no Pixi.
import { isPayload, isSpacecraft, MODULE_TYPES, opposite, portsOf, touristsFor, type MissionPatch, type ModuleId, type ModuleTypeId, type PlacedModule, type Placement, type Side, type Station } from "../sim";
import { CELL, edgeFrame, MODULE_INSET, type Point } from "./geometry";

export type SpacecraftKind =
  /** A blunt cone on a trunk: it carries crew, or a Host contract's visitors. */
  | "crew"
  /** A cylinder, its solar wings folded along it. */
  | "cargo"
  /** Long and sleek, with a row of windows: tourists. */
  | "liner"
  /** A sponsor's payload on a module carrier. */
  | "payload"
  /** The same on a bigger frame. */
  | "large-payload";

/** How many cells long each kind is drawn, out from its docking port. All are one cell wide, so they fit side by side at a Spaceport. */
export const SPACECRAFT_CELLS: Record<SpacecraftKind, number> = { crew: 2, cargo: 2, liner: 3, payload: 2, "large-payload": 2 };

export interface SpacecraftLook {
  kind: SpacecraftKind;
  /** The mission's patch, on the station's own capsules. */
  patch?: MissionPatch;
  /** It's about to undock: its lights blink. */
  leaving: boolean;
}

/** What kind of spacecraft this is, from what it carries. */
export function spacecraftKind(type: ModuleTypeId, tourists: boolean): SpacecraftKind {
  if (isPayload(type)) return type === "large-payload" ? "large-payload" : "payload";
  if (tourists) return "liner";
  return MODULE_TYPES[type].seats > 0 ? "crew" : "cargo";
}

/** The look of a spacecraft at the station; undefined for a module. */
export function spacecraftLook(station: Station, module: PlacedModule): SpacecraftLook | undefined {
  if (!isSpacecraft(module.type)) return undefined;
  const kind = spacecraftKind(module.type, touristsFor(station, module.hostFor));
  const c = station.campaign;
  // Unloaded and leaving, or taking the old crew home once the handover is done.
  const leaving = c !== null && (c.deliveries.some((d) => d.moduleId === module.id && d.leavesAt !== undefined) || c.decisions.some((d) => d.rotation?.leaving === module.id));
  return { kind, leaving, ...(kind === "crew" && module.hostFor === undefined ? { patch: station.mission } : {}) };
}

/** Where a spacecraft is drawn: its docking end, the way it lies out from it, and the space it covers. */
export interface Berth {
  /** The middle of its docking end. */
  at: Point;
  /** Away from the station, along the spacecraft. */
  out: [number, number];
  /** The side of it that docks. */
  side: Side;
  /** From its docking end to its tail. */
  length: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A spacecraft's berth, once docked. */
export function berthOf(placement: Placement, kind: SpacecraftKind): Berth {
  const port = portsOf(placement)[0]!;
  const { x, y, out } = edgeFrame(port);
  const away: [number, number] = [-out[0] || 0, -out[1] || 0];
  const length = SPACECRAFT_CELLS[kind] * CELL - MODULE_INSET * 2;
  const half = CELL / 2 - MODULE_INSET;
  const [tailX, tailY] = [x + away[0] * length, y + away[1] * length];
  const across = away[0] !== 0;
  return {
    at: { x, y },
    out: away,
    side: port.side,
    length,
    left: across ? Math.min(x, tailX) : x - half,
    top: across ? y - half : Math.min(y, tailY),
    width: across ? length : half * 2,
    height: across ? half * 2 : length,
  };
}

/** How far out an arrival starts and a departure ends: off screen at any usual zoom. */
export const FLIGHT = CELL * 30;

/** How far a spacecraft still has to come at this docking progress, 0 to 1: fast from far off, slowing to a stop at the port. */
export const flightOut = (progress: number): number => FLIGHT * (1 - Math.min(1, Math.max(0, progress))) ** 2;

/** How solid it's drawn: it fades in or out only at the far end of its flight, so it never pops. */
export const flightFade = (progress: number): number => Math.min(1, Math.max(0, progress) / 0.06);

/** Docking progress at a moment, a tick and the part of the next one gone by. */
export const dockingProgress = (attachment: { until: number }, ticks: number, moment: number): number => Math.min(1, Math.max(0, 1 - (attachment.until - moment) / ticks));

/** The way in to a module that is docking: straight out from the port it joins by. */
export const wayIn = (joinedBy: Side): [number, number] => ({ north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] })[opposite(joinedBy)] as [number, number];

/** How long a departure takes to fly off, in ms of real time, so it's seen at any speed. */
export const DEPARTURE_MS = 6000;
/** And to fade away where it stands, when motion is reduced. */
export const DEPARTURE_FADE_MS = 600;

/** How far off a departing spacecraft is and how solid, a share `t` of the way through its departure: slow at first, then away. */
export const departing = (t: number, still: boolean): { out: number; alpha: number } =>
  still ? { out: 0, alpha: 1 - Math.min(1, t) } : { out: flightOut(1 - t), alpha: flightFade(1 - t) };

/** The spacecraft that undocked between two moments of the same campaign: at the station before, and gone now. One still flying in hasn't left, only been undone. */
export function undocked(before: Station, after: Station): PlacedModule[] {
  if (!before.campaign || !after.campaign || before.modules === after.modules || after.tick < before.tick) return [];
  const here = new Set<ModuleId>(after.modules.map((m) => m.id));
  return before.modules.filter((m) => isSpacecraft(m.type) && !m.attachment && !here.has(m.id));
}
