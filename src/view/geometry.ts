// Where things sit on a drawn module, in grid space (pixels at zoom 1). Shared
// by what draws the station and what works out where crew stand. No Pixi.
import { footprintOf, isSpacecraft, MODULE_TYPES, type ModuleTypeId, outward, type PlacedPort, type Placement } from "../sim";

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

/**
 * How far a module's hull sits inside its cells in the Illustrated look. A
 * room one cell wide is built out nearly to the edge of its cells, so its crew
 * and its fittings all fit (#270, #331); its ports stay where they are.
 */
export function hullInset(id: ModuleTypeId): number {
  const type = MODULE_TYPES[id];
  return type.pressurised && Math.min(type.width, type.height) === 1 && !isSpacecraft(id) ? 3 : MODULE_INSET;
}

/** A module's hull as the Illustrated look draws it. */
export function hullBounds(placement: Placement): { left: number; top: number; width: number; height: number } {
  const { left, top, width, height } = bounds(placement);
  const grow = MODULE_INSET - hullInset(placement.type);
  return { left: left - grow, top: top - grow, width: width + grow * 2, height: height + grow * 2 };
}

/** How thick a hull is drawn where it's cut through. */
export const WALL = 5;

/** How much of the wall at the top of the screen shows its face, down onto the deck (#329). */
export const WALL_FACE = 7;

export interface Rect extends Point {
  w: number;
  h: number;
}

/** Point on the module's outer edge for a port or hardpoint, plus outward and along directions. */
export function edgeFrame(point: PlacedPort) {
  const cx = point.x * CELL + CELL / 2;
  const cy = point.y * CELL + CELL / 2;
  const edge = CELL / 2 - MODULE_INSET;
  const out = outward(point.side);
  return {
    x: cx + out[0] * edge,
    y: cy + out[1] * edge,
    out,
    along: [-out[1], out[0]] as [number, number],
  };
}

/** A rectangle starting `from` px outward from the edge, `depth` deep and `span` wide. */
export function outwardRect(point: PlacedPort, from: number, depth: number, span: number): number[] {
  const f = edgeFrame(point);
  const corner = (o: number, a: number) => [f.x + f.out[0] * o + f.along[0] * a, f.y + f.out[1] * o + f.along[1] * a];
  return [...corner(from, -span / 2), ...corner(from + depth, -span / 2), ...corner(from + depth, span / 2), ...corner(from, span / 2)];
}
