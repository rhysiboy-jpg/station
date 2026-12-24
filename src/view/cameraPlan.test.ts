// Camera mode's plan (#342): every module once, in its place and turned the right way.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createCampaign, createStation, footprintOf, loadStation, MODULE_TYPES, newModule, outward, portsOf, type ModuleTypeId, type Rotation, type Station } from "../sim";
import { cameraPlan, footprintSpan } from "./cameraPlan";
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
});
