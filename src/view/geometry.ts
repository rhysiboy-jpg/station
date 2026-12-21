// Where things sit on a drawn module, in grid space (pixels at zoom 1). Shared
// by what draws the station and what works out where crew stand. No Pixi.
import { footprintOf, isSpacecraft, MODULE_TYPES, type Placement, type PlacedPort } from "../sim";

/** Size of one grid cell in screen pixels. */
export const CELL = 48;

/** How far a module's outline sits inside its cells. */
export const MODULE_INSET = 6;

export interface Point {
  x: number;
  y: number;
}

/** A module's outline. */
export function bounds(placement: Placement): { left: number; top: number; width: number; height: number } {
  const cells = footprintOf(placement);
  const xs = cells.map((c) => c.x);
  const ys = cells.map((c) => c.y);
  const left = Math.min(...xs) * CELL + MODULE_INSET;
  const top = Math.min(...ys) * CELL + MODULE_INSET;
  return {
    left,
    top,
    width: (Math.max(...xs) + 1) * CELL - MODULE_INSET - left,
    height: (Math.max(...ys) + 1) * CELL - MODULE_INSET - top,
  };
}

/** How thick a cut-through hull is drawn. */
export const WALL = 4;

export interface Rect { x: number; y: number; w: number; h: number }

/** A run of fittings along one long wall: `far` for the right or bottom one. */
function alongWall(placement: Placement, index: number, far: boolean, length: number, depth: number, gap: number): Rect {
  const { left, top, width, height } = bounds(placement);
  const start = WALL + 1 + index * (length + gap);
  return height > width
    ? { x: far ? left + width - WALL - depth : left + WALL, y: top + start, w: depth, h: length }
    : { x: left + start, y: far ? top + height - WALL - depth : top + WALL, w: length, h: depth };
}

const small = (p: Placement) => { const b = bounds(p); return Math.max(b.width, b.height) <= CELL; };

/** A slot's rack, against the left or top wall. */
export const slotRect = (placement: Placement, index: number): Rect => small(placement) ? alongWall(placement, index, false, 9, 7, 9) : alongWall(placement, index, false, 14, 9, 4);

export const bunkRects = (p: Placement): Rect[] => Array.from({ length: isSpacecraft(p.type) ? 0 : MODULE_TYPES[p.type].beds }, (_, i) => alongWall(p, i, true, 20, 11, 6));

export const tankRects = (p: Placement): Rect[] => {
  const t = MODULE_TYPES[p.type];
  return t.waterTank > 0 && t.beds === 0 && !small(p) && !isSpacecraft(p.type) ? [0, 1, 2, 3].map((i) => alongWall(p, i, true, 9, 9, 9)) : [];
};

/** Point on the module's outer edge for a port or hardpoint, plus outward and along directions. */
export function edgeFrame(point: PlacedPort) {
  const cx = point.x * CELL + CELL / 2;
  const cy = point.y * CELL + CELL / 2;
  const edge = CELL / 2 - MODULE_INSET;
  const out = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[point.side] as [number, number];
  return {
    x: cx + out[0] * edge,
    y: cy + out[1] * edge,
    out,
    along: [-out[1], out[0]] as [number, number],
  };
}
