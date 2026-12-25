// Equipment outside a module as drawn (#333).
import { describe, expect, it } from "vitest";
import { EQUIPMENT_TYPES, type EquipmentType, type EquipmentTypeId, type PlacedPort, type Side } from "../sim";
import { CELL } from "./geometry";
import { drawHardware } from "./hardwareView";

const outside = (Object.keys(EQUIPMENT_TYPES) as EquipmentTypeId[]).filter((id) => EQUIPMENT_TYPES[id].mount === "external");
const OUT: Record<Side, [number, number]> = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] };

describe("equipment outside a module (#333)", () => {
  it.each(outside)("%s stays inside the cells it takes up, whichever way it faces, and fills most of them", (id) => {
    for (const side of Object.keys(OUT) as Side[]) {
      const [dx, dy] = OUT[side];
      const hardpoint = { x: 2, y: 3, side } as PlacedPort;
      // A piece across two hardpoints has its other half in the next cell along.
      const spans = (EQUIPMENT_TYPES[id] as EquipmentType).spans === 2;
      const partner = spans ? ({ ...hardpoint, x: 2 + Math.abs(dy), y: 3 + Math.abs(dx) } as PlacedPort) : undefined;
      const drawing = drawHardware(hardpoint, id, false, partner);
      drawing.show({ panel: { face: 1, lit: 1 }, glow: 1 });
      const parts = drawing.g.children.map((c) => c.getLocalBounds());
      const b = { minX: Math.min(...parts.map((p) => p.minX)), minY: Math.min(...parts.map((p) => p.minY)), maxX: Math.max(...parts.map((p) => p.maxX)), maxY: Math.max(...parts.map((p) => p.maxY)) };
      // Its bracket reaches back over the gap to the hull it's on; its shadow falls a little outside.
      const spill = 3;
      const back = 9;
      const long = (EQUIPMENT_TYPES[id] as EquipmentType).length ?? 1;
      const cells = [...Array.from({ length: long }, (_, i) => ({ x: hardpoint.x + dx * i, y: hardpoint.y + dy * i })), ...(partner ? [partner] : [])].map((h) => ({ x: (h.x + dx) * CELL, y: (h.y + dy) * CELL }));
      const left = Math.min(...cells.map((c) => c.x)) - (dx > 0 ? back : spill);
      const top = Math.min(...cells.map((c) => c.y)) - (dy > 0 ? back : spill);
      const right = Math.max(...cells.map((c) => c.x)) + CELL + (dx < 0 ? back : spill);
      const bottom = Math.max(...cells.map((c) => c.y)) + CELL + (dy < 0 ? back : spill);
      expect(b.minX, `${side} left`).toBeGreaterThanOrEqual(left);
      expect(b.minY, `${side} top`).toBeGreaterThanOrEqual(top);
      expect(b.maxX, `${side} right`).toBeLessThanOrEqual(right);
      expect(b.maxY, `${side} bottom`).toBeLessThanOrEqual(bottom);
      expect(Math.max(b.maxX - b.minX, b.maxY - b.minY)).toBeGreaterThan(CELL * (long - 0.25));
    }
  });

  it("wear dulls a radiator's metal, never its glow (#338)", () => {
    for (const id of outside) {
      const clean = drawHardware({ x: 2, y: 3, side: "north" } as PlacedPort, id);
      const worn = drawHardware({ x: 2, y: 3, side: "north" } as PlacedPort, id, false, undefined, 1);
      for (const d of [clean, worn]) d.show({ glow: 1 });
      expect(worn.g.tint, id).toBe(0xffffff);
      expect(worn.g.children[0]!.tint, id).not.toBe(clean.g.children[0]!.tint);
      // Its glow is the only part a state fades in, so it's the one that isn't dulled.
      if (EQUIPMENT_TYPES[id].name.toLowerCase().includes("radiator")) expect(worn.g.children.some((c, i) => i > 0 && c.tint === 0xffffff), id).toBe(true);
    }
  });
});
