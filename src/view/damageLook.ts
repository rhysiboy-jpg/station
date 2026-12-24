// What damage and wear show in the Illustrated look (#272): fires, smoke,
// holes venting air, scorch marks, burnt-out modules, a strike's flash, and
// the grime of wear. Pure: read from the station's state and the clock, with
// no Pixi. Never more than the player has been told: a small leak crew haven't
// found yet shows nowhere, since finding it is the puzzle.
import { badgeSpot } from "./interior";
import {
  outward,
  footprintOf,
  hardpointsOf,
  isDamaged,
  isSpacecraft,
  stationReadings,
  NOMINAL_PRESSURE_KPA,
  pressureOf,
  SMOKE,
  wornPieces,
  type ModuleId,
  type PlacedModule,
  type Side,
  type Station,
} from "../sim";
import { mountId } from "./equipmentState";
import { CELL, edgeFrame, hullInset, MODULE_INSET, type Point } from "./geometry";
import { blend } from "./palette";

const SIDES: readonly Side[] = ["north", "east", "south", "west"];

/** Somewhere on the station's outside, and the way out from it. */
export interface OuterSpot extends Point {
  out: readonly [number, number];
}

/** A hole letting air out: on its module's hull, with a scorch mark round it until it's patched. */
export interface Vent extends OuterSpot {
  moduleId: ModuleId;
  size: "small" | "large";
}

export interface DamageLook {
  /** Holes crew know of. */
  vents: Vent[];
  /** Where Damaged external equipment is mounted: scorched until it's repaired. */
  scorches: OuterSpot[];
  /** Modules a fire burnt out: black inside until a Refit. */
  burnt: ModuleId[];
  /** Grime, 0 clean to 1 worn out, by mountId for equipment and by "m" and id for hulls. Clean ones are absent. */
  grime: Record<string, number>;
}

export const hullId = (id: ModuleId): string => `m${id}`;

/** Grime comes in steps, so that wear creeping up each tick doesn't draw the station again each time. */
const GRIME_STEPS = 5;
export const grimeOf = (wear: number): number => Math.round(Math.min(1, Math.max(0, wear)) * GRIME_STEPS) / GRIME_STEPS;

/**
 * Where on a module's hull a hole goes: on the side it was struck, on an edge
 * with nothing joined to it, clear of the middle of the cell, where ports and
 * hardpoints are, and of the module's badge (#338). Its `nth` hole goes somewhere else.
 */
export function holeSpot(station: Station, module: PlacedModule, side: Side | undefined, nth = 0): OuterSpot {
  const key = (x: number, y: number) => `${x},${y}`;
  const own = footprintOf(module);
  const mine = new Set(own.map((c) => key(c.x, c.y)));
  const others = new Set(station.modules.flatMap((m) => (m.id === module.id ? [] : footprintOf(m).map((c) => key(c.x, c.y)))));
  const edges = (side ? [side, ...SIDES.filter((s) => s !== side)] : SIDES).map((s) => {
    const [dx, dy] = outward(s);
    const edge = own.filter((c) => !mine.has(key(c.x + dx, c.y + dy)));
    return { side: s, edge, open: edge.filter((c) => !others.has(key(c.x + dx, c.y + dy))) };
  });
  const at = edges.find((e) => e.open.length > 0) ?? edges[0]!;
  const cells = at.open.length > 0 ? at.open : at.edge;
  const out = outward(at.side);
  const reach = CELL / 2 - hullInset(module.type);
  const spots = [15, -15].flatMap((off) => cells.map((cell): OuterSpot => ({ x: (cell.x + 0.5) * CELL + out[0] * reach - out[1] * off, y: (cell.y + 0.5) * CELL + out[1] * reach + out[0] * off, out })));
  const badge = badgeSpot(module);
  const clear = spots.filter((s) => s.x < badge.x || s.x > badge.x + badge.w || s.y < badge.y || s.y > badge.y + badge.h);
  const from = clear.length > 0 ? clear : spots;
  return from[nth % from.length]!;
}

/** The damage and wear drawn on the station: what changes only when something happens to it. */
export function damageLook(station: Station): DamageLook {
  const module = (id: ModuleId) => station.modules.find((m) => m.id === id);
  const holes = new Map<ModuleId, number>();
  const vents = station.leaks.flatMap((leak): Vent[] => {
    const m = module(leak.moduleId);
    if (!leak.found || !m) return [];
    const nth = holes.get(m.id) ?? 0;
    holes.set(m.id, nth + 1);
    return [{ ...holeSpot(station, m, leak.side, nth), moduleId: m.id, size: leak.size }];
  });
  const scorches =
    station.damaged.length === 0
      ? []
      : station.modules.flatMap((m) =>
          hardpointsOf(station, m).flatMap((h) => {
            if (!h.equipment || !isDamaged(station, m.id, h.index)) return [];
            const { x, y, out } = edgeFrame(h);
            return [{ x, y, out }];
          }),
        );

  // Modules don't wear, but their hulls get as grimy as what's fitted on them, on average.
  const grime: Record<string, number> = {};
  const worn = new Map<ModuleId, { sum: number; pieces: number }>();
  if (Object.keys(station.wear).length > 0) {
    for (const p of wornPieces(station)) {
      const step = grimeOf(p.wear);
      if (step > 0) grime[mountId(p.moduleId, p.mount.kind, p.mount.index)] = step;
      const all = worn.get(p.moduleId) ?? { sum: 0, pieces: 0 };
      worn.set(p.moduleId, { sum: all.sum + p.wear, pieces: all.pieces + 1 });
    }
    for (const [id, { sum, pieces }] of worn) if (grimeOf(sum / pieces) > 0) grime[hullId(id)] = grimeOf(sum / pieces);
  }
  return { vents, scorches, burnt: station.burntOut, grime };
}

/** Damage whose look moves with the readings: worked out once a tick, and shown without drawing the station again. */
export interface DamageNow {
  /** How thick the smoke is drawn in each module with any, 0 to 1. */
  haze: Record<ModuleId, number>;
  /** How hard each module with a hole is venting: its share of nominal pressure. */
  venting: Record<ModuleId, number>;
  /** The last strike, while its flash lasts: when it hit, for how many ticks it shows, and where. */
  strike: { tick: number; lasts: number; at: OuterSpot } | undefined;
}

/** How thick smoke is drawn: seen as soon as there is much, and at its thickest past the red limit, still thin enough to see through. */
export const hazeOf = (gPerM3: number): number => (gPerM3 <= 0 ? 0 : Math.min(1, Math.sqrt(gPerM3 / (SMOKE.red * 1.5))));

/** `speed` is the clock's, so a strike's flash lasts as long to watch whatever it is. */
export function damageNow(station: Station, speed = 1): DamageNow {
  const haze: DamageNow["haze"] = {};
  if (station.fires.length > 0 || Object.values(station.air).some((a) => a.smoke)) {
    for (const [id, air] of Object.entries(stationReadings(station).lifeSupport.modules)) if (air.smoke > 0) haze[Number(id)] = hazeOf(air.smoke);
  }
  const venting: DamageNow["venting"] = {};
  for (const l of station.leaks) venting[l.moduleId] = Math.min(1, pressureOf(station, l.moduleId) / NOMINAL_PRESSURE_KPA);
  return { haze, venting, strike: strikeSpot(station, FLASH_TICKS * Math.max(1, speed)) };
}

/** How long a strike's flash lasts at 1×, in ticks. */
export const FLASH_TICKS = 12;

/** Where the last strike's flash is, while it lasts. */
function strikeSpot(station: Station, lasts: number): DamageNow["strike"] {
  const s = station.campaign?.lastStrike;
  if (!s || s.outcome === "missed" || flashStrength(s.tick, station.tick, lasts) === 0) return undefined;
  const module = station.modules.find((m) => m.id === s.moduleId);
  if (!module || s.outcome === "small") return { tick: s.tick, lasts, at: sideOf(station, s.side) };
  const hardpoint = s.hardpoint === undefined ? undefined : hardpointsOf(station, module)[s.hardpoint];
  if (hardpoint) {
    const f = edgeFrame(hardpoint);
    return { tick: s.tick, lasts, at: { x: f.x + f.out[0] * CELL * 0.4, y: f.y + f.out[1] * CELL * 0.4, out: f.out } };
  }
  const holes = station.leaks.filter((l) => l.moduleId === module.id && l.found).length;
  return { tick: s.tick, lasts, at: holeSpot(station, module, s.side, s.outcome === "large" ? Math.max(0, holes - 1) : 0) };
}

/** Just off the middle of a side of the whole station: all the news says of where a small leak is. */
function sideOf(station: Station, side: Side): OuterSpot {
  const cells = station.modules.filter((m) => !isSpacecraft(m.type)).flatMap(footprintOf);
  const [left, right] = [Math.min(...cells.map((c) => c.x)), Math.max(...cells.map((c) => c.x)) + 1];
  const [top, bottom] = [Math.min(...cells.map((c) => c.y)), Math.max(...cells.map((c) => c.y)) + 1];
  const out = outward(side);
  const [halfW, halfH] = [((right - left) * CELL) / 2 + MODULE_INSET, ((bottom - top) * CELL) / 2 + MODULE_INSET];
  return { x: ((left + right) * CELL) / 2 + out[0] * halfW, y: ((top + bottom) * CELL) / 2 + out[1] * halfH, out };
}

/** How bright a strike's flash is at this moment: full as it hits, then fading out. With motion reduced it's a steady mark for as long. */
export function flashStrength(struckAt: number, moment: number, lasts = FLASH_TICKS, steady = false): number {
  const age = moment - struckAt;
  if (age < 0 || age >= lasts) return 0;
  return steady ? 0.6 : 1 - age / lasts;
}

/** How high a module's flames stand, about 1, from a clock in tenths of a second that stops when the game is paused. Still with motion reduced. No two modules in step. */
export function flicker(clock: number, moduleId: ModuleId, steady: boolean): number {
  if (steady) return 1;
  return 1 + 0.1 * Math.sin(clock * 0.55 + moduleId * 1.7) + 0.06 * Math.sin(clock * 0.91 + moduleId);
}

const PUFFS = 12;

/** The puffs of a hole's jet, each `out` 0 at the hole to 1 where it's gone. */
export function puffs(clock: number, steady: boolean): number[] {
  const drift = steady ? 0 : clock / 14;
  return Array.from({ length: PUFFS }, (_, i) => (i / PUFFS + drift) % 1);
}

/** What grime does to whatever it's on: a slight brown-grey cast. Subtle on purpose: the Wear overlay is where wear is read. */
export const grimeTint = (grime: number): number => blend(0xffffff, 0xcfc3b0, grime);

/** Two tints, one over the other. */
export function multiply(a: number, b: number): number {
  const ch = (k: number) => Math.round((((a >> k) & 0xff) * ((b >> k) & 0xff)) / 255);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
