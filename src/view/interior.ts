// What stands inside each module in the Illustrated look's cutaway (#270): racks
// for its slots, bunks, tanks, planters, benches. Worked out from the module's
// data and its look, laid out in the module's own frame (as if unturned, with
// (0, 0) the hull's top-left corner), so a turned module turns its fittings with
// it and they never stand in its doorways. The drawing and the crew's places
// both read it, so nobody stands on the furniture. Pure: no Pixi.
import { MODULE_TYPES, type ModuleTypeId, type Placement } from "../sim";
import { CELL, hullBounds, hullInset, WALL, type Point, type Rect } from "./geometry";
import { moduleLook } from "./moduleLook";

export type FittingKind = "rack" | "bunk" | "galley" | "table" | "tank" | "planter" | "workbench" | "fabricator" | "glovebox" | "seats" | "crate" | "suits" | "bench" | "bearing";

export interface Fitting extends Rect {
  kind: FittingKind;
  /** A rack's slot. */
  slot?: number;
  /** Something people sit in or float over, so it doesn't keep them off it. */
  open?: true;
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
    else if (detail === "seats") for (const y of [11, h - 11]) for (const x of [16, w - 10]) add("seats", x - 5, y - 4, 10, 8, { open: true });
    else if (detail === "cargo") for (const y of [8, h - 15]) add("crate", w - WALL - 11, y, 9, 7);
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

/** Whether a module's name runs up it rather than across: along a long module, or between an upright spacecraft's seats. */
export function nameRunsUp(placement: Placement): boolean {
  const { width, height } = hullBounds(placement);
  return height > width || (height === width && placement.rotation % 180 !== 0 && moduleLook(placement.type).silhouette === "craft");
}

/** The middle of a slot's rack, in grid space. */
export function rackCentre(placement: Placement, slot: number): Point {
  const rack = fittingsOf(placement.type).find((f) => f.slot === slot);
  return rack ? toGrid(placement, { x: rack.x + rack.w / 2, y: rack.y + rack.h / 2 }) : toGrid(placement, { x: hullSize(placement.type).w / 2, y: hullSize(placement.type).h / 2 });
}
