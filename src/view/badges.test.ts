// Module badges (#330): one for each kind of module, no two alike, and never
// over a slot, a port or anyone standing in the room.
import { describe, expect, it } from "vitest";
import { hardpointsOf, isSpacecraft, MODULE_TYPES, portsOf, type ModuleTypeId, type PlacedModule, type Placement, type Station } from "../sim";
import { BADGES } from "./badges";
import { ZOOM_MIN } from "../ui/camera";
import { bodyOf, bodyWide, crewPlaces } from "./crewLook";
import { bounds, edgeFrame, type Rect } from "./geometry";
import { airlockMarkSpot, badgeSpot, roofBadge, fittingsOf, toGrid } from "./interior";

const modules = Object.keys(MODULE_TYPES) as ModuleTypeId[];
const ROTATIONS = [0, 90, 180, 270] as const;
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** A rectangle in the module's own frame, as placed. */
const placed = (p: Placement, r: Rect): Rect => {
  const [a, b] = [toGrid(p, r), toGrid(p, { x: r.x + r.w, y: r.y + r.h })];
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
};

describe("badges on roofs, from far out (#339)", () => {
  it.each(modules.filter((id) => !isSpacecraft(id)))("%s: in the middle, on its roof, and big enough to read at the smallest zoom", (id) => {
    for (const rotation of ROTATIONS) {
      const placement: Placement = { type: id, position: { x: 2, y: -3 }, rotation };
      const { left, top, width, height } = bounds(placement);
      const { x, y, size } = roofBadge(placement);
      expect([x, y]).toEqual([left + width / 2, top + height / 2]);
      expect(size).toBeLessThan(Math.min(width, height));
      expect(size * ZOOM_MIN).toBeGreaterThan(6);
    }
  });
});

describe("module badges (#330, M15)", () => {
  it("every kind of module has one, and no two are alike", () => {
    expect(Object.keys(BADGES).sort()).toEqual([...modules].sort());
    for (const id of modules) expect(BADGES[id].length, id).toBeGreaterThan(0);
    expect(new Set(Object.values(BADGES).map((b) => JSON.stringify(b.map((m) => m.d)))).size).toBe(modules.length);
  });

  it.each(modules)("%s: stays inside its plate", (id) => {
    for (const { d } of BADGES[id]) for (const n of d.match(/-?\d+(\.\d+)?/g) ?? []) expect(Math.abs(Number(n)), d).toBeLessThanOrEqual(12);
  });

  it.each(modules.filter((id) => !isSpacecraft(id)))("%s: covers no slot, port, hardpoint, airlock mark or crew member, whichever way it's turned", (id) => {
    for (const rotation of ROTATIONS) {
      const placement: Placement = { type: id, position: { x: 2, y: -3 }, rotation };
      const type = MODULE_TYPES[id];
      const module: PlacedModule = { ...placement, id: 1, slots: Array.from({ length: type.slots }, () => null), hardpoints: type.hardpoints.map(() => null), crew: type.maxCrew };
      const badge = badgeSpot(placement);
      const clear = (r: Rect, what: string) => expect(overlap(badge, r), `${what} at ${rotation}`).toBe(false);
      for (const f of type.pressurised ? fittingsOf(id) : []) clear(placed(placement, f), f.kind);
      const station = { modules: [module] } as unknown as Station;
      for (const p of [...portsOf(placement), ...hardpointsOf(station, module)]) {
        const { x, y } = edgeFrame(p);
        clear({ x: x - 7, y: y - 7, w: 14, h: 14 }, `${p.side} port`);
      }
      if ("airlock" in type && type.airlock && type.pressurised) {
        const { x, y } = toGrid(placement, airlockMarkSpot(id));
        clear({ x: x - 4.5, y: y - 4.5, w: 9, h: 9 }, "airlock mark");
      }
      for (const place of crewPlaces(module, Array.from({ length: type.maxCrew }, () => ({})))) {
        const r = bodyWide(place.size);
        for (const { x, y } of bodyOf(place)) clear({ x: x - r * 0.7, y: y - r * 0.7, w: r * 1.4, h: r * 1.4 }, "crew");
      }
      // On the hull, or just over its edge.
      const { left, top, width, height } = bounds(placement);
      expect(overlap(badge, { x: left, y: top, w: width, h: height })).toBe(true);
    }
  });
});
