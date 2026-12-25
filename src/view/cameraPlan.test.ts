// Camera mode's plan (#342): every module once, in its place and turned the right way.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { connectionsOf, createCampaign, createStation, EQUIPMENT_TYPES, footprintOf, hardpointsOf, isSpacecraft, loadStation, MODULE_TYPES, newModule, outward, portsOf, spanPartner, type ModuleTypeId, type PlacedPort, type Rotation, type Station } from "../sim";
import { cameraPlan, equipmentCells, footprintSpan } from "./cameraPlan";
import { panelState } from "./equipmentLook";
import { equipmentStates, mountId } from "./equipmentState";
import { hardware } from "./palette";

const TYPES = Object.keys(MODULE_TYPES) as ModuleTypeId[];
const saved = (name: string): Station => {
  const result = loadStation(readFileSync(`bench/fixtures/${name}.json`, "utf8"));
  if (!result.ok) throw new Error(result.message);
  return result.station;
};
const only = (type: ModuleTypeId, rotation: Rotation): Station => ({ ...createStation(), modules: [newModule(5, { type, position: { x: 2, y: 3 }, rotation })] });

describe("camera mode's plan (#342)", () => {
  it.each(["sandbox100", "freeplay", "chapter5"])("has every module of %s once, over its own cells", (name) => {
    const station = saved(name);
    const plan = cameraPlan(station);
    expect(plan.modules.map((m) => m.id)).toEqual(station.modules.map((m) => m.id));
    for (const m of station.modules) {
      const part = plan.modules.find((p) => p.id === m.id)!;
      const cells = footprintOf(m);
      const span = footprintSpan(part);
      expect(part.type).toBe(m.type);
      expect(span.x).toEqual([Math.min(...cells.map((c) => c.x)), Math.max(...cells.map((c) => c.x)) + 1]);
      expect(span.z).toEqual([Math.min(...cells.map((c) => c.y)), Math.max(...cells.map((c) => c.y)) + 1]);
    }
  });

  it("puts every Connection and open port where the game has them, in stations from before and after #351", () => {
    const edge = (p: PlacedPort) => ({ x: p.x + 0.5 + outward(p.side)[0] / 2, z: p.y + 0.5 + outward(p.side)[1] / 2, side: p.side });
    for (const station of [saved("sandbox100"), saved("freeplay"), saved("chapter5"), createCampaign(1)]) {
      const plan = cameraPlan(station);
      const connections = connectionsOf(station);
      expect(plan.joins).toMatchObject(connections.map((c) => edge(c.a.port)));
      const joined = new Set(connections.flatMap((c) => [c.a, c.b]).map((e) => `${e.port.x},${e.port.y},${e.port.side}`));
      expect(plan.ports).toMatchObject(station.modules.flatMap(portsOf).filter((p) => !joined.has(`${p.x},${p.y},${p.side}`)).map(edge));
    }
  });

  it("draws a chain of new wide modules straight (#351)", () => {
    const chain = (["habitat", "lab", "greenhouse", "workshop", "spaceport"] as const).reduce<Station>((s, type, i) => {
      const y = i === 0 ? 0 : 1 + i * 2;
      return { ...s, modules: [...s.modules, newModule(i + 1, { type, position: { x: 0, y }, rotation: 0 })] };
    }, { ...createStation(), modules: [] });
    const plan = cameraPlan(chain);
    expect(plan.joins).toHaveLength(4);
    expect(new Set(plan.modules.map((m) => m.x)).size).toBe(1);
    expect(new Set(plan.joins.map((j) => j.x)).size).toBe(1);
  });

  it.each(TYPES.flatMap((t) => ([0, 90, 180, 270] as const).map((r) => [t, r] as const)))("turns a %s at %s so that its ports are where the game has them", (type, rotation) => {
    const station = only(type, rotation);
    const [part] = cameraPlan(station).modules;
    const angle = (part!.turn * Math.PI) / 180;
    // Each port's place on the unturned module, turned as the drawing turns it, lands on the placed port's edge.
    // A spacecraft's one port is at the near end of its length.
    const ports = MODULE_TYPES[type].ports.map((p) => {
      const out = outward(p.side);
      const long = part!.silhouette === "craft" ? part!.width - 1 : 0;
      const [x, z] = [p.x + long + 0.5 + out[0] / 2 - part!.width / 2, p.y + 0.5 + out[1] / 2 - part!.depth / 2];
      return [part!.x + x * Math.cos(angle) - z * Math.sin(angle), part!.z + x * Math.sin(angle) + z * Math.cos(angle)];
    });
    portsOf(station.modules[0]!).forEach((p, i) => {
      const out = outward(p.side);
      expect(ports[i]![0]).toBeCloseTo(p.x + 0.5 + out[0] / 2);
      expect(ports[i]![1]).toBeCloseTo(p.y + 0.5 + out[1] / 2);
    });
  });

  it("joins or shuts every port", () => {
    const station = saved("freeplay");
    const plan = cameraPlan(station);
    expect(plan.joins.length).toBeGreaterThan(0);
    expect(plan.joins.length * 2 + plan.ports.length).toBe(station.modules.flatMap((m) => portsOf(m)).length);
  });

  it("lights every module but the Offline ones", () => {
    const station = createCampaign(1);
    const [first, ...rest] = station.modules;
    const plan = cameraPlan({ ...station, offline: [first!.id] });
    expect(plan.modules.find((m) => m.id === first!.id)!.lit).toBe(false);
    expect(plan.modules.filter((m) => m.lit).map((m) => m.id)).toEqual(rest.map((m) => m.id));
  });

  it("uses the station look's room colours", () => {
    expect(cameraPlan(only("habitat", 0)).modules[0]!.colours.band).toBe(hardware.roomLiving);
    expect(cameraPlan(only("lab", 0)).modules[0]!.colours.band).toBe(hardware.roomScience);
  });

  it("leaves the station as it was, and copes with none", () => {
    const station = createCampaign(1);
    const before = JSON.stringify(station);
    cameraPlan(station);
    expect(JSON.stringify(station)).toBe(before);
    expect(cameraPlan({ ...station, modules: [] })).toMatchObject({ modules: [], radius: 1 });
  });

  it.each(["sandbox100", "freeplay", "chapter5"])("has every piece of equipment outside %s once, over the cells it takes up (#343)", (name) => {
    const station = saved(name);
    const fitted = station.modules.flatMap((m) => m.hardpoints.flatMap((type, i) => (type ? [{ id: mountId(m.id, "hardpoint", i), type, m, i }] : [])));
    const plan = cameraPlan(station);
    expect(fitted.length).toBeGreaterThan(0);
    expect(plan.equipment.map(({ id, type }) => ({ id, type }))).toEqual(fitted.map(({ id, type }) => ({ id, type })));
    fitted.forEach(({ type, m, i }, n) => {
      const spans = "spans" in EQUIPMENT_TYPES[type];
      const faces = [i, ...(spans ? [spanPartner(m, i)!] : [])].map((at) => hardpointsOf(station, m)[at]!);
      expect(equipmentCells(plan.equipment[n]!)).toEqual(faces.map(({ x, y, side }) => ({ x: x + 0.5 + outward(side)[0], z: y + 0.5 + outward(side)[1] })));
    });
  });

  it("turns solar panels as far as the game does, and glows its radiators as brightly (#343)", () => {
    const station = saved("freeplay");
    const states = equipmentStates(station, 0);
    for (const tick of [0, 130, 300, 700]) {
      const now = { ...station, tick };
      const panels = cameraPlan(now).equipment.filter((e) => e.look.shape === "panel");
      expect(panels.length).toBeGreaterThan(0);
      for (const p of panels) expect(Math.cos(p.lean)).toBeCloseTo(panelState(tick / 1200, 0).face);
    }
    const fins = cameraPlan(station).equipment.filter((e) => e.look.shape === "fins");
    expect(fins.length).toBeGreaterThan(0);
    for (const f of fins) expect(f.glow).toBe(states[f.id]?.glow);
  });

  it("points a docked spacecraft out from its port (#343)", () => {
    const station = saved("freeplay");
    const ships = cameraPlan(station).modules.filter((m) => m.craft);
    expect(ships.length).toBe(station.modules.filter((m) => isSpacecraft(m.type)).length);
    expect(ships.length).toBeGreaterThan(0);
    for (const s of ships) {
      const [ox, oz] = outward(s.craft!.from.side);
      // From its docking end, all of it lies out that way.
      expect([s.x, s.z]).toEqual([s.craft!.from.x + (ox * s.width) / 2, s.craft!.from.z + (oz * s.width) / 2]);
      // And what it's docked to is right behind it.
      const behind = { x: Math.floor(s.craft!.from.x - ox / 2), y: Math.floor(s.craft!.from.z - oz / 2) };
      expect(station.modules.some((m) => m.id !== s.id && footprintOf(m).some((c) => c.x === behind.x && c.y === behind.y))).toBe(true);
    }
  });

  it("puts the Mission patch on the station's biggest hull and on its own crew spacecraft only (#343)", () => {
    const station = saved("freeplay");
    const host = newModule(900, { type: "crew-vehicle", position: { x: 50, y: 50 }, rotation: 0 });
    const plan = cameraPlan({ ...station, modules: [...station.modules, { ...host, hostFor: 1 }] });
    const patched = plan.modules.filter((m) => m.patch);
    const own = patched.filter((m) => !m.craft);
    expect(own).toHaveLength(1);
    expect(own[0]!.patch).toEqual(station.mission);
    expect(own[0]!.width * own[0]!.depth).toBe(Math.max(...plan.modules.filter((m) => m.silhouette === "hull").map((m) => m.width * m.depth)));
    expect(patched.filter((m) => m.craft).map((m) => m.id)).toEqual(station.modules.filter((m) => m.type === "crew-vehicle").map((m) => m.id));
  });
});
