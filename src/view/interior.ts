// What stands inside each module in the Illustrated look's cutaway (#270): racks
// for its slots, bunks, tanks, planters, benches. Worked out from the module's
// data and its look, laid out in the module's own frame (as if unturned, with
// (0, 0) the hull's top-left corner), so a turned module turns its fittings with
// it and they never stand in its doorways. The drawing and the crew's places
// both read it, so nobody stands on the furniture. Pure: no Pixi.
import { MODULE_TYPES, type ModuleTypeId, type Placement } from "../sim";
import { CELL, hullBounds, hullInset, WALL, type Point, type Rect } from "./geometry";
import { moduleLook } from "./moduleLook";

export type FittingKind = "rack" | "bunk" | "galley" | "table" | "tank" | "planter" | "workbench" | "fabricator" | "glovebox" | "suits" | "bench" | "bearing";

export interface Fitting extends Rect {
  kind: FittingKind;
  /** A rack's slot. */
  slot?: number;
}

/** A module's hull, unturned. */
export const hullSize = (id: ModuleTypeId): { w: number; h: number } => ({ w: MODULE_TYPES[id].width * CELL - hullInset(id) * 2, h: MODULE_TYPES[id].height * CELL - hullInset(id) * 2 });

export function fittingsOf(id: ModuleTypeId): Fitting[] {
  const type = MODULE_TYPES[id];
  const { silhouette, details } = moduleLook(id);
  const { w, h } = hullSize(id);
  const small = Math.max(w, h) <= CELL;
  const list: Fitting[] = [];
  const add = (kind: FittingKind, x: number, y: number, fw: number, fh: number, more: Partial<Fitting> = {}) => void list.push({ kind, x, y, w: fw, h: fh, ...more });

  // Racks down the west wall, below its top doorway; in a one-cell module, in the corners between its doorways.
  for (let i = 0; i < type.slots; i++) {
    if (small) {
      const inset = silhouette === "expandable" ? 7 : WALL;
      add("rack", i < 2 ? inset : w - inset - 7, i % 2 === 0 ? inset : h - inset - 7, 7, 7, { slot: i });
    } else add("rack", WALL, 11 + i * 17, 9, 14, { slot: i });
  }
  for (const detail of details) {
    if (detail === "bunks") {
      // Down the east wall, or along the outer floor of a long ring.
      for (let i = 0; i < type.beds; i++) {
        if (w > h) add("bunk", WALL + 9 + (i * (w - 2 * WALL - 10)) / type.beds, h - WALL - 10, 20, 9);
        else add("bunk", w - WALL - 11, 8 + i * 24, 11, 20);
      }
    } else if (detail === "galley") {
      add("galley", WALL, h - 42, 10, 34);
      add("table", 26, h - 38, 18, 18);
    } else if (detail === "tanks") {
      for (let y = 9; y < h / 2 - 6; y += 10.5) add("tank", w - WALL - 10, y, 9, 9);
    } else if (detail === "planters") {
      add("planter", 18, 15, 14, h - 27);
      add("planter", 52, 11, 14, h - 27);
    } else if (detail === "workbench") {
      add("workbench", w - WALL - 12, 10, 12, 46);
      add("fabricator", WALL, h - 46, 18, 26);
    } else if (detail === "glovebox") add("glovebox", w - WALL - 11, 10, 11, 42);
    else if (detail === "outer-hatch") add("suits", WALL, h - WALL - 8, 7, 8);
    else if (detail === "bearing") add("bearing", w / 2 - 11, type.ports.find((p) => "kind" in p && p.kind === "spin")?.side === "north" ? 5 : h - 27, 22, 22);
    else if (detail === "lounge") for (const y of [18, h - 27]) add("bench", 27, y, 30, 9);
  }
  return list;
}

/** A point in a module's own frame, in grid space as placed: each clockwise quarter turn takes (x, y) to (h - y, x). */
export function toGrid(placement: Placement, point: Point): Point {
  let { x, y } = point;
  let { w, h } = hullSize(placement.type);
  for (let i = 0; i < placement.rotation / 90; i++) {
    [x, y] = [h - y, x];
    [w, h] = [h, w];
  }
  const { left, top } = hullBounds(placement);
  return { x: left + x, y: top + y };
}

/** Where an airlock's mark goes, in the module's own frame: the corner its fittings leave clear. */
export const airlockMarkSpot = (id: ModuleTypeId): Point => ({ x: hullSize(id).w - WALL - 6.5, y: WALL + 6.5 });

/** How big a Module badge's plate is, and how far it hangs over the hull's corner (#330). */
export const BADGE_SIZE = 14;
const BADGE_OVER = 4;

/**
 * Where a module's badge goes, in grid space: on a corner of its hull, the top
 * left one as seen on screen if that's clear of its slots, fittings and doorways,
 * or the next that is. In the middle of what isn't a room (a truss, a cabinet).
 */
export function badgeSpot(placement: Placement): Rect {
  const id = placement.type;
  const type = MODULE_TYPES[id];
  const { w, h } = hullSize(id);
  const size = BADGE_SIZE;
  const spot = ({ x, y }: Point): Rect => {
    const middle = toGrid(placement, { x: x + size / 2, y: y + size / 2 });
    return { x: middle.x - size / 2, y: middle.y - size / 2, w: size, h: size };
  };
  if (!type.pressurised) return spot({ x: (w - size) / 2, y: (h - size) / 2 });
  const [near, right, bottom] = [-BADGE_OVER, w - size + BADGE_OVER, h - size + BADGE_OVER];
  const mark = airlockMarkSpot(id);
  const taken: Rect[] = [...fittingsOf(id), ...("airlock" in type && type.airlock ? [{ x: mark.x - 5, y: mark.y - 5, w: 10, h: 10 }] : [])];
  const covers = (at: Point) => taken.some((r) => at.x < r.x + r.w && r.x < at.x + size && at.y < r.y + r.h && r.y < at.y + size);
  // Clockwise from the top left as placed: each quarter turn moves the corners on by one.
  const corners: Point[] = [{ x: near, y: near }, { x: right, y: near }, { x: right, y: bottom }, { x: near, y: bottom }];
  const turned = corners.map((_, i) => corners[(i + 4 - placement.rotation / 90) % 4]!);
  return spot(turned.find((at) => !covers(at)) ?? turned[0]!);
}

/** The middle of a slot's rack, in grid space. */
export function rackCentre(placement: Placement, slot: number): Point {
  const rack = fittingsOf(placement.type).find((f) => f.slot === slot);
  return rack ? toGrid(placement, { x: rack.x + rack.w / 2, y: rack.y + rack.h / 2 }) : toGrid(placement, { x: hullSize(placement.type).w / 2, y: hullSize(placement.type).h / 2 });
}
