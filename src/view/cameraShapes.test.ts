// Every part has a 3D shape in Camera mode (#343, rules M16 and E15): a part added without one, or one that
// sticks out of its cells, fails here. The shapes are built for real; only the canvas they're coloured on is a stand-in.
import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createStation, EQUIPMENT_TYPES, isSpacecraft, MODULE_TYPES, newModule, type EquipmentType, type EquipmentTypeId, type ModuleTypeId, type Station } from "../sim";
import { cameraPlan, equipmentCells, type CameraPlan } from "./cameraPlan";
import { buildStation } from "./cameraShapes";
import { hardwareLook } from "./equipmentLook";
import { spacecraftKind } from "./spacecraftLook";

beforeAll(() => {
  const pen = new Proxy({}, { get: () => () => {}, set: () => true });
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) });
  vi.stubGlobal("Path2D", class {});
});
afterAll(() => vi.unstubAllGlobals());

const modules = Object.keys(MODULE_TYPES) as ModuleTypeId[];
const outside = (Object.keys(EQUIPMENT_TYPES) as EquipmentTypeId[]).filter((id) => EQUIPMENT_TYPES[id].mount === "external");
const alone = (type: ModuleTypeId): Station => ({ ...createStation(), modules: [newModule(1, { type, position: { x: 0, y: 0 }, rotation: 0 })] });

/** What a plan builds: how many corners it has, its outlines left out, and the box round it. */
function built(plan: CameraPlan): { corners: number; box: THREE.Box3 } {
  const group = buildStation(plan);
  let corners = 0;
  const box = new THREE.Box3();
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.name === "outlines") return;
    const at = o.geometry.getAttribute("position");
    corners += at.count;
    expect(Array.from(at.array).every(Number.isFinite)).toBe(true);
    box.expandByObject(o);
  });
  return { corners, box };
}
const bare = { equipment: [], joins: [], ports: [] };

/** How many cells long a piece is (#352). */
const longOf = (type: EquipmentTypeId): number => (EQUIPMENT_TYPES[type] as EquipmentType).length ?? 1;

describe("3D shapes (#343)", () => {
  it.each(modules)("M16: a %s has a closed shape that fills its cells and stays inside them", (type) => {
    const plan = { ...cameraPlan(alone(type)), ...bare };
    const { corners, box } = built(plan);
    const size = box.getSize(new THREE.Vector3());
    expect(corners).toBeGreaterThan(100);
    // From the station's middle, so half its cells either way.
    const m = plan.modules[0]!;
    for (const [axis, cells] of [["x", m.width], ["z", m.depth]] as const) {
      expect(Math.max(-box.min[axis], box.max[axis])).toBeLessThanOrEqual(cells / 2 + 0.01);
      expect(size[axis]).toBeGreaterThan(cells * 0.5);
    }
    expect(size.y).toBeGreaterThan(0.3);
  });

  it.each(outside)("E15: %s has a 3D shape that stays in its own cells", (type) => {
    const plan = cameraPlan(alone("truss"));
    const at = { x: 1, z: 0.5, side: "east" } as const;
    const partner = "spans" in EQUIPMENT_TYPES[type] ? { partner: { x: 1, z: 1.5, side: "east" } as const } : {};
    for (const lean of [0, 1.2]) {
      const piece = { id: "1:h0", type, look: hardwareLook(type), at, length: longOf(type), ...partner, lean, glow: 0.5 };
      const { corners, box } = built({ ...plan, ...bare, modules: [], centre: { x: 0, z: 0 }, equipment: [piece] });
      expect(corners).toBeGreaterThan(100);
      const cells = equipmentCells(piece);
      expect(box.max.x).toBeLessThanOrEqual(1 + longOf(type));
      // A long one fills its length.
      expect(box.max.x).toBeGreaterThan(longOf(type) > 1 ? 0.8 + longOf(type) : 1);
      // Its mast reaches back to the module it's on, but not through it.
      expect(box.min.x).toBeGreaterThan(0.6);
      expect(box.min.z).toBeGreaterThanOrEqual(Math.min(...cells.map((c) => c.z)) - 0.5);
      expect(box.max.z).toBeLessThanOrEqual(Math.max(...cells.map((c) => c.z)) + 0.5);
      expect(Math.max(-box.min.y, box.max.y)).toBeLessThan(0.75);
    }
  });

  it("a solar panel has solar cells along all of its length (#352)", () => {
    const plan = cameraPlan(alone("truss"));
    const piece = { id: "1:h0", type: "solar-panel", look: hardwareLook("solar-panel"), at: { x: 1, z: 0.5, side: "east" }, lean: 0, glow: 0 } as const;
    const [one, two, three] = [1, 2, 3].map((length) => built({ ...plan, ...bare, modules: [], equipment: [{ ...piece, length }] }).corners) as [number, number, number];
    expect(two).toBeGreaterThan(one);
    expect(three - two).toBe(two - one);
  });

  it("no two pieces of equipment, and no two kinds of spacecraft, share a shape", () => {
    const plan = cameraPlan(alone("truss"));
    const shapes = outside.map((type) => {
      const piece = { id: "1:h0", type, look: hardwareLook(type), at: { x: 1, z: 0.5, side: "east" } as const, length: longOf(type), lean: 0, glow: 0 };
      const { corners, box } = built({ ...plan, ...bare, modules: [], equipment: [piece] });
      return `${corners}:${box.getSize(new THREE.Vector3()).toArray().map((n) => n.toFixed(2)).join()}`;
    });
    expect(new Set(shapes).size).toBe(outside.length);
    const ships = modules.filter((id) => isSpacecraft(id));
    const hulls = ships.map((type) => `${spacecraftKind(type)} ${JSON.stringify(built({ ...cameraPlan(alone(type)), ...bare }))}`);
    expect(new Set(hulls.map((h) => h.split(" ")[1])).size).toBe(new Set(ships.map(spacecraftKind)).size);
  });
});
