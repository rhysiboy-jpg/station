// What's fixed to the walls inside each module in the Illustrated look's cutaway
// (#270, #331): racks for its slots, sleeping bags, tanks, planters, tools: a few
// big things, strapped, clipped or fixed, since nothing has any weight outside
// the Centrifuge ring. Worked out from the module's
// data and its look, laid out in the module's own frame (as if unturned, with
// (0, 0) the hull's top-left corner), so a turned module turns its fittings with
// it and they never stand in its doorways. The drawing and the crew's places
// both read it, so nobody stands on the furniture. Pure: no Pixi.
import { MODULE_TYPES, portListOf, type ModuleTypeId, type Placement, type Side } from "../sim";
import { CELL, hullBounds, hullInset, WALL, type Point, type Rect } from "./geometry";
import { moduleLook } from "./moduleLook";

export type FittingKind =
  /** A slot's place on the wall. */
  | "rack"
  /** A sleeping bag strapped to the wall, where nothing has any weight. */
  | "sleeping-bag"
  /** An ordinary bed with a pillow: only where there's gravity, in the Centrifuge ring. */
  | "bed"
  /** A wall panel with a warmer, and pouches clipped to it. */
  | "food-station"
  | "tank"
  /** An air fan in the wall, behind a grille. */
  | "fan"
  | "planter"
  /** Tools held on a wall panel. */
  | "tools"
  | "glovebox"
  | "suit"
  /** The Spaceport's arrivals screens. */
  | "console"
  /** Loops to hook a foot in, to wait by without drifting off. */
  | "foot-loops"
  /** Cargo strapped to the wall. */
  | "bag"
  | "bearing";

export interface Fitting extends Rect {
  kind: FittingKind;
  /** A rack's slot. */
  slot?: number;
}

/** A module's hull, unturned. */
export const hullSize = (id: ModuleTypeId): { w: number; h: number } => ({ w: MODULE_TYPES[id].width * CELL - hullInset(id) * 2, h: MODULE_TYPES[id].height * CELL - hullInset(id) * 2 });

/** How much of a corner a Module badge takes inside the hull (#330). */
const BADGE_CORNER = 10;

const meets = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Each doorway and the way in from it, which nothing hangs in. In a small room only the middle of the way is kept. */
function waysIn(id: ModuleTypeId, formerPorts?: true): Rect[] {
  const { w, h } = hullSize(id);
  const deep = Math.min(w, h) > CELL ? 11 : 0;
  const ways: { side: Side; along: number; half: number; reach: number }[] = portListOf({ type: id, ...(formerPorts && { formerPorts }) }).flatMap((p) => {
    const along = (p.side === "north" || p.side === "south" ? p.x : p.y) * CELL + CELL / 2 - hullInset(id);
    return [
      { side: p.side, along, half: 8, reach: WALL + deep },
      { side: p.side, along, half: 4, reach: WALL + 14 },
    ];
  });
  // An airlock's own way out, in the wall with no doorway.
  if (moduleLook(id).details.includes("outer-hatch")) ways.push({ side: "east", along: h / 2, half: 4, reach: WALL + 14 });
  return ways.map(({ side, along, half, reach }) =>
    side === "north" ? { x: along - half, y: 0, w: half * 2, h: reach } : side === "south" ? { x: along - half, y: h - reach, w: half * 2, h: reach } : side === "west" ? { x: 0, y: along - half, w: reach, h: half * 2 } : { x: w - reach, y: along - half, w: reach, h: half * 2 },
  );
}

const layouts = new Map<string, Fitting[]>();

/**
 * What stands in a module: its slots first, then what makes it the room it is,
 * each hung on the first stretch of wall with room for it, clear of the
 * doorways and the ways in from them, the badge's corner and the airlock's mark.
 * One with its former ports (#351) keeps the arrangement that suits them.
 */
export function fittingsOf(id: ModuleTypeId, formerPorts?: true): Fitting[] {
  const key = formerPorts ? `${id}:former` : id;
  let list = layouts.get(key);
  if (!list) layouts.set(key, (list = layOut(id, formerPorts)));
  return list;
}

function layOut(id: ModuleTypeId, formerPorts?: true): Fitting[] {
  const type = MODULE_TYPES[id];
  const { silhouette, details } = moduleLook(id);
  const { w, h } = hullSize(id);
  if (!type.pressurised) return [];
  const list: Fitting[] = [];
  const inset = silhouette === "expandable" ? WALL + 2 : WALL;
  const mark = airlockMarkSpot(id);
  const kept: Rect[] = [...waysIn(id, formerPorts), { x: 0, y: 0, w: BADGE_CORNER, h: BADGE_CORNER }, ...(type.airlock ? [{ x: mark.x - 5, y: mark.y - 5, w: 10, h: 10 }] : [])];
  /** Hangs something `long` along the wall and `deep` out from it on the first of these walls with room. */
  const hang = (kind: FittingKind, long: number, deep: number, walls: readonly Side[], more: Partial<Fitting> = {}): boolean => {
    for (const wall of walls) {
      const upright = wall === "east" || wall === "west";
      const [fw, fh] = upright ? [deep, long] : [long, deep];
      for (let d = inset; d + long <= (upright ? h : w) - inset; d++) {
        const at: Rect = { x: wall === "west" ? inset : wall === "east" ? w - inset - deep : d, y: wall === "north" ? inset : wall === "south" ? h - inset - deep : d, w: fw, h: fh };
        // A little apart from the next.
        const room: Rect = { x: at.x - 1, y: at.y - 1, w: fw + 2, h: fh + 2 };
        if (kept.some((r) => meets(at, r)) || list.some((r) => meets(room, r))) continue;
        list.push({ kind, ...at, ...more });
        return true;
      }
    }
    return false;
  };

  const small = Math.max(w, h) <= CELL;
  const narrow = Math.min(w, h) <= CELL;
  // The Greenhouse's long trays need its long walls, so they go up before its rack.
  if (details.includes("planters")) for (const wall of ["north", "south"] as const) hang("planter", 48, 17, [wall]);
  for (let slot = 0; slot < type.slots; slot++) {
    if (silhouette === "expandable") hang("rack", 12, 12, ["east"], { slot });
    else if (small) hang("rack", 12, 12, ["south", "north"], { slot });
    else if (narrow) hang("rack", 19, 12, ["east", "west"], { slot });
    // A fabricator takes the length of its wall.
    else if (details.includes("workbench")) hang("rack", 42, 20, ["north", "east"], { slot });
    // Down the wall beside the beds, or round the corner from the door.
    else hang("rack", 20, 18, type.beds > 0 || type.slots === 1 ? ["east", "north", "west"] : ["north", "east", "west"], { slot });
  }
  for (const detail of details) {
    if (detail === "bunks") {
      if (silhouette === "rim") for (let i = 0; i < type.beds; i++) list.push({ kind: "bed", x: WALL + 14 + (i * (w - 2 * WALL - 24)) / type.beds, y: h - WALL - 14, w: 27, h: 14 });
      else for (let i = 0; i < type.beds; i++) hang("sleeping-bag", 21, 15, ["west", "south"]);
    } else if (detail === "food-station") hang("food-station", 38, 18, ["south", "north"]) || hang("food-station", 24, 16, ["south", "north", "west"]);
    else if (detail === "tanks") {
      for (let i = 0; i < 2; i++) hang("tank", 19, 11, ["west", "east"]);
      hang("fan", 13, 13, ["west"]);
    } else if (detail === "planters") hang("planter", 32, 15, ["west"]);
    else if (detail === "workbench") hang("tools", 48, 17, ["south", "west"]);
    else if (detail === "glovebox") hang("glovebox", 46, 20, ["south", "west"]);
    else if (detail === "arrivals") {
      hang("console", 34, 14, ["north"]);
      hang("foot-loops", 30, 6, ["west"]);
      hang("foot-loops", 30, 6, ["east"]);
      for (let i = 0; i < 2; i++) hang("bag", 13, 12, ["south"]);
    } else if (detail === "outer-hatch") for (let i = 0; i < 2; i++) hang("suit", 12, 12, ["south"]);
    else if (detail === "bearing") {
      const north = type.ports.find((p) => "kind" in p && p.kind === "spin")?.side === "north";
      list.push({ kind: "bearing", x: w / 2 - 14, y: north ? 6 : h - 34, w: 28, h: 28 });
    } else if (detail === "bags") for (let i = 0; i < (small ? 1 : 2); i++) hang("bag", small ? 11 : 14, 11, small ? ["south"] : ["west"]);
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
 * or the next that is. In the middle of an open frame, which has no corner to put it on.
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
  if (moduleLook(id).silhouette === "lattice") return spot({ x: (w - size) / 2, y: (h - size) / 2 });
  const [near, right, bottom] = [-BADGE_OVER, w - size + BADGE_OVER, h - size + BADGE_OVER];
  const mark = airlockMarkSpot(id);
  const taken: Rect[] = [...fittingsOf(id, placement.formerPorts), ...("airlock" in type && type.airlock ? [{ x: mark.x - 5, y: mark.y - 5, w: 10, h: 10 }] : [])];
  const covers = (at: Point) => taken.some((r) => meets({ ...at, w: size, h: size }, r));
  // Clockwise from the top left as placed: each quarter turn moves the corners on by one.
  const corners: Point[] = [{ x: near, y: near }, { x: right, y: near }, { x: right, y: bottom }, { x: near, y: bottom }];
  const turned = corners.map((_, i) => corners[(i + 4 - placement.rotation / 90) % 4]!);
  return spot(turned.find((at) => !covers(at)) ?? turned[0]!);
}

/** The middle of a slot's rack, in grid space. */
export function rackCentre(placement: Placement, slot: number): Point {
  const rack = fittingsOf(placement.type, placement.formerPorts).find((f) => f.slot === slot);
  return rack ? toGrid(placement, { x: rack.x + rack.w / 2, y: rack.y + rack.h / 2 }) : toGrid(placement, { x: hullSize(placement.type).w / 2, y: hullSize(placement.type).h / 2 });
}

/** Where a module's badge goes from far out, and how big (#339): in the middle of its roof, as big as its band allows, so it can still be read. */
export function roofBadge(placement: Placement): { x: number; y: number; size: number } {
  const { left, top, width, height } = hullBounds(placement);
  return { x: left + width / 2, y: top + height / 2, size: Math.min(44, Math.min(width, height) * 0.72) };
}
