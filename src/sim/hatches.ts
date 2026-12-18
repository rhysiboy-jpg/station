// Hatches (#154): the player closes or opens a Hatch, the Connection between
// two pressurised modules, at once and at no cost, even while paused. A closed
// hatch stops air (the fans) and crew; power, heat and data pass through its
// frame (ADR 0005, amended). Closing one never seals crew in: those on the
// side being sealed off move out through it first, or it won't close.
import { MODULE_TYPES } from "./content";
import type { GridCell } from "./geometry";
import { cutOffFromAirOf, networksOf } from "./networks";
import { connectionsFor, connectionsOf, hatchKey, type Connection } from "./placement";
import { crewRoomOf, isOffline, type ModuleId, type PlacedModule, type Station } from "./station";
import { failureOf } from "./failure";
import { fireIn } from "./fire";

export type HatchRejection = "no-such-hatch" | "no-way-out";

export interface Hatch {
  key: string;
  connection: Connection;
  closed: boolean;
}

type Result = { ok: true; station: Station } | { ok: false; reason: HatchRejection; message: string };

const pressurised = (station: Station, id: ModuleId) => {
  const m = station.modules.find((x) => x.id === id);
  return m !== undefined && MODULE_TYPES[m.type].pressurised;
};

/** Every Hatch on the station: a connection between two pressurised modules. */
export function hatchesOf(station: Station): Hatch[] {
  const closed = new Set(station.closedHatches);
  return connectionsOf(station)
    .filter(({ a, b }) => pressurised(station, a.moduleId) && pressurised(station, b.moduleId))
    .map((connection) => {
      const key = hatchKey(connection);
      return { key, connection, closed: closed.has(key) };
    });
}

/** The hatch on this edge of a cell, if any. */
export function hatchAt(station: Station, cell: GridCell, side: string): Hatch | undefined {
  return hatchesOf(station).find(({ connection: { a, b } }) =>
    [a.port, b.port].some((p) => p.x === cell.x && p.y === cell.y && p.side === side),
  );
}

/** The air network holding a module, as a set, or just the module if it's on none. */
function sideOf(station: Station, id: ModuleId): Set<ModuleId> {
  return new Set(networksOf(station, "air").find((n) => n.moduleIds.includes(id))?.moduleIds ?? [id]);
}

/**
 * Whether a closed hatch keeps crew from going between two modules: joined
 * through air with every hatch open, but not as the hatches stand.
 */
export function sealedApart(station: Station, from: ModuleId, to: ModuleId): boolean {
  if (station.closedHatches.length === 0) return false;
  return sideOf({ ...station, closedHatches: [] }, from).has(to) && !sideOf(station, from).has(to);
}

/**
 * Closes an open hatch or opens a closed one. Closing seals off the side of
 * `seal`, one of the two modules it joins (the one the player clicked beside);
 * without it, the smaller side.
 */
export function toggleHatch(station: Station, key: string, seal?: ModuleId): Result {
  const hatch = hatchesOf(station).find((h) => h.key === key);
  if (!hatch) return { ok: false, reason: "no-such-hatch", message: "There's no hatch there." };
  if (hatch.closed) return { ok: true, station: { ...station, closedHatches: station.closedHatches.filter((k) => k !== key) } };

  const closed: Station = { ...station, closedHatches: [...station.closedHatches, key] };
  const { a, b } = hatch.connection;
  const sideA = sideOf(closed, a.moduleId);
  if (sideA.has(b.moduleId)) return { ok: true, station: closed };
  const sideB = sideOf(closed, b.moduleId);

  // The side being sealed off: the one asked for, or else the smaller (on a tie, the one without the station's first module).
  const first = station.modules[0]?.id ?? -1;
  const aSealed =
    seal === a.moduleId || (seal !== b.moduleId && (sideA.size < sideB.size || (sideA.size === sideB.size && !sideA.has(first))));
  const [sealed, open, through] = aSealed ? [sideA, sideB, b.moduleId] : [sideB, sideA, a.moduleId];
  const leaving = station.modules.filter((m) => sealed.has(m.id) && m.crew > 0);
  if (leaving.length === 0) return { ok: true, station: closed };

  // Crew go out through the hatch to the nearest modules beyond it with room, filling each in turn: never into a
  // burning module or one with anything in red for crew (#218).
  const status = failureOf(station).modules;
  const refuges = nearestFirst(closed, through, open).filter((id) => {
    const m = closed.modules.find((x) => x.id === id) as PlacedModule;
    const unfit = fireIn(station, id) !== undefined || (status[id]?.warnings.some((w) => w.level === "red" && w.condition !== "power") ?? false);
    return MODULE_TYPES[m.type].pressurised && !isOffline(station, id) && m.attachment?.stage !== "docking" && !unfit;
  });
  const crew = new Map(station.modules.map((m) => [m.id, m.crew]));
  const room = (id: ModuleId) => crewRoomOf(station.modules.find((x) => x.id === id) as PlacedModule, crew.get(id) ?? 0);
  for (const m of leaving) {
    let left = m.crew;
    for (const id of refuges) {
      const moving = Math.max(0, Math.min(room(id), left));
      crew.set(id, (crew.get(id) ?? 0) + moving);
      left -= moving;
      if (left === 0) break;
    }
    if (left > 0) {
      const name = MODULE_TYPES[m.type].name.toLowerCase();
      return { ok: false, reason: "no-way-out", message: `Closing it would seal crew in the ${name} with nowhere to go: there's no room for them on the other side.` };
    }
    crew.set(m.id, 0);
  }
  const modules = station.modules.map((m) => (crew.get(m.id) === m.crew ? m : { ...m, crew: crew.get(m.id) ?? 0 }));
  return { ok: true, station: { ...closed, modules } };
}

/** The modules of one side, nearest first from `start` through its air connections (lowest id on a tie). */
function nearestFirst(station: Station, start: ModuleId, side: Set<ModuleId>): ModuleId[] {
  const neighbours = new Map<ModuleId, ModuleId[]>();
  for (const { a, b } of connectionsFor(station, "air")) {
    if (!side.has(a.moduleId) || !side.has(b.moduleId)) continue;
    neighbours.set(a.moduleId, [...(neighbours.get(a.moduleId) ?? []), b.moduleId]);
    neighbours.set(b.moduleId, [...(neighbours.get(b.moduleId) ?? []), a.moduleId]);
  }
  const order: ModuleId[] = [];
  const seen = new Set([start]);
  let ring = [start];
  while (ring.length > 0) {
    order.push(...[...ring].sort((x, y) => x - y));
    const next: ModuleId[] = [];
    for (const id of ring) for (const n of neighbours.get(id) ?? []) if (!seen.has(n)) (seen.add(n), next.push(n));
    ring = next;
  }
  return order;
}

/** Whether a module is cut off from the station's air only because hatches are closed. */
export function sealedOff(station: Station, id: ModuleId): boolean {
  return station.closedHatches.length > 0 && cutOffFromAirOf(station).includes(id) && !cutOffFromAirOf({ ...station, closedHatches: [] }).includes(id);
}
