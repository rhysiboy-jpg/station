// Camera mode's camera (#342): it goes where it's sent, and never into the station or Earth.
import { describe, expect, it } from "vitest";
import { createStation, newModule, type ModuleTypeId } from "../sim";
import { cameraPlan, footprintSpan } from "./cameraPlan";
import { earthBelow, eyeOf, firstView, lookedRound, moved, tilted, zoomed, type Viewpoint } from "./viewpoint";

const at = (type: ModuleTypeId, id: number, x: number, y: number) => newModule(id, { type, position: { x, y }, rotation: 0 });
const plan = cameraPlan({ ...createStation(), modules: [at("habitat", 1, 0, 0), at("lab", 2, 5, 1), at("centrifuge-ring", 3, 0, 8)] });
const start = firstView(plan);

describe("camera mode's camera (#342)", () => {
  it("starts above the station, looking at its middle from outside it", () => {
    expect(start.target).toEqual({ x: 0, y: 0, z: 0 });
    expect(eyeOf(start).y).toBeGreaterThan(0);
    expect(start.distance).toBeGreaterThan(plan.radius);
    expect(start.tilt).toBe(0);
  });

  it("looks round without changing how far off it is", () => {
    const v = lookedRound(start, 0.5, 0.1, plan);
    expect(v.round).toBeCloseTo(start.round + 0.5);
    expect(v.above).toBeCloseTo(start.above + 0.1);
    expect(v.distance).toBeCloseTo(start.distance);
  });

  it("moves right to the right of the picture, and up, tilted or not", () => {
    const level = { ...start, round: 0, above: 0 };
    expect(moved(level, 0.1, 0, plan).target.x).toBeGreaterThan(0);
    expect(moved(level, 0, 0.1, plan).target.y).toBeGreaterThan(0);
    // With the camera on its side, clockwise, the picture's right is the world's down.
    const side = moved({ ...level, tilt: Math.PI / 2 }, 0.1, 0, plan);
    expect(side.target.x).toBeCloseTo(0);
    expect(side.target.y).toBeLessThan(0);
  });

  it("zooms within limits, and tilts all the way round", () => {
    expect(zoomed(start, 1.25, plan).distance).toBeCloseTo(start.distance / 1.25);
    expect(zoomed(start, 0.0001, plan).distance).toBeLessThan(plan.radius * 5 + 20);
    expect(tilted(start, 0.2, plan).tilt).toBeCloseTo(0.2);
    expect(tilted({ ...start, tilt: 3 }, 0.3, plan).tilt).toBeCloseTo(3.3 - 2 * Math.PI);
  });

  it("stays out of every module and above Earth, wherever it's sent", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
    let v: Viewpoint = start;
    for (let i = 0; i < 2000; i++) {
      v = lookedRound(v, random() * 2, random(), plan);
      v = moved(v, random() * 0.6, random() * 0.6, plan);
      v = zoomed(v, 1.15 + random(), plan);
      v = tilted(v, random(), plan);
      const eye = eyeOf(v);
      expect(eye.y).toBeGreaterThan(-earthBelow(plan));
      const [x, z] = [eye.x + plan.centre.x, eye.z + plan.centre.z];
      for (const m of plan.modules) {
        const span = footprintSpan(m);
        const within = Math.abs(eye.y) < m.reach && x > span.x[0] && x < span.x[1] && z > span.z[0] && z < span.z[1];
        expect(within).toBe(false);
      }
    }
  });
});
