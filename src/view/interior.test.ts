// What stands inside each module (#270): it fits its hull and leaves the doorways clear.
import { describe, expect, it } from "vitest";
import { isSpacecraft, MODULE_TYPES, portsOf, type ModuleTypeId, type Placement } from "../sim";
import { CELL, edgeFrame, hullInset, MODULE_INSET, type Rect } from "./geometry";
import { fittingsOf, hullSize, toGrid } from "./interior";

// Cutaways only: a spacecraft is a closed hull (#271).
const pressurised = (Object.keys(MODULE_TYPES) as ModuleTypeId[]).filter((id) => MODULE_TYPES[id].pressurised && !isSpacecraft(id));
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("a module's fittings (#270)", () => {
  it.each(pressurised)("%s: a rack a slot, somewhere to sleep a bed, all inside the hull and apart", (id) => {
    const fittings = fittingsOf(id);
    expect(fittings.filter((f) => f.kind === "rack").map((f) => f.slot)).toEqual(Array.from({ length: MODULE_TYPES[id].slots }, (_, i) => i));
    expect(fittings.filter((f) => f.kind === "sleeping-bag" || f.kind === "bed")).toHaveLength(MODULE_TYPES[id].beds);
    // Ordinary beds only where there's gravity to lie in them by (#331, #332).
    expect(fittings.some((f) => f.kind === "bed")).toBe(id === "centrifuge-ring");
    const { w, h } = hullSize(id);
    for (const f of fittings) {
      expect(f.x >= 0 && f.y >= 0 && f.x + f.w <= w && f.y + f.h <= h, `${f.kind} at ${f.x},${f.y}`).toBe(true);
      for (const other of fittings) if (other !== f) expect(overlap(f, other), `${f.kind} and ${other.kind}`).toBe(false);
    }
  });

  it.each(pressurised)("%s: nothing stands in a doorway", (id) => {
    const { w, h } = hullSize(id);
    for (const p of MODULE_TYPES[id].ports) {
      const along = (p.side === "north" || p.side === "south" ? p.x : p.y) * CELL + CELL / 2 - hullInset(id);
      const door: Rect = p.side === "north" ? { x: along - 7, y: 0, w: 14, h: 5 } : p.side === "south" ? { x: along - 7, y: h - 5, w: 14, h: 5 } : p.side === "west" ? { x: 0, y: along - 7, w: 5, h: 14 } : { x: w - 5, y: along - 7, w: 5, h: 14 };
      for (const f of fittingsOf(id)) expect(overlap(f, door), `${f.kind} in the ${p.side} doorway`).toBe(false);
    }
  });

  it("each working room has its own things in it (#331, #332)", () => {
    const kinds = (id: ModuleTypeId) => [...new Set(fittingsOf(id).map((f) => f.kind))].filter((k) => k !== "rack").sort();
    expect(kinds("habitat")).toEqual(["food-station", "sleeping-bag"]);
    expect(kinds("lab")).toEqual(["glovebox"]);
    expect(kinds("life-support")).toEqual(["fan", "tank"]);
    expect(kinds("greenhouse")).toEqual(["planter"]);
    expect(kinds("workshop")).toEqual(["tools"]);
    expect(kinds("spaceport")).toEqual(["bag", "console", "foot-loops"]);
    expect(kinds("airlock")).toEqual(["suit"]);
    expect(kinds("spin-hub")).toEqual(["bearing"]);
    expect(fittingsOf("airlock")).toHaveLength(2);
    expect(fittingsOf("greenhouse").filter((f) => f.kind === "planter")).toHaveLength(3);
  });

  it("turn with their module: a doorway in its own frame lands on its port at every rotation", () => {
    for (const id of pressurised) {
      const { w, h } = hullSize(id);
      for (const rotation of [0, 90, 180, 270] as const) {
        const placement: Placement = { type: id, position: { x: 3, y: -2 }, rotation };
        portsOf(placement).forEach((port, i) => {
          const p = MODULE_TYPES[id].ports[i]!;
          const along = (p.side === "north" || p.side === "south" ? p.x : p.y) * CELL + CELL / 2 - hullInset(id);
          const door = p.side === "north" ? { x: along, y: 0 } : p.side === "south" ? { x: along, y: h } : p.side === "west" ? { x: 0, y: along } : { x: w, y: along };
          const at = toGrid(placement, door);
          const frame = edgeFrame(port);
          // A one-cell room's hull stands a little further out than its ports are marked.
          const out = MODULE_INSET - hullInset(id);
          expect(at.x, `${id} at ${rotation}`).toBeCloseTo(frame.x + frame.out[0] * out);
          expect(at.y, `${id} at ${rotation}`).toBeCloseTo(frame.y + frame.out[1] * out);
        });
      }
    }
  });
});
