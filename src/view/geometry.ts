// Where things sit on a drawn module, in grid space (pixels at zoom 1). Shared
// by what draws the station and what works out where crew stand. No Pixi.
import { footprintOf, type Placement, type PlacedPort } from "../sim";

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

/** The top-left corner of a slot's rack, in the row along the module's top-left edge. */
export function slotCorner(placement: Placement, index: number): Point {
  const { left, top } = bounds(placement);
  return { x: left + 5 + index * 9, y: top + 5 };
}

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
