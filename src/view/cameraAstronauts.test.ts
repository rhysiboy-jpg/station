// The astronauts placed outside in Camera mode (#347): kept out of the hulls, and moved as the picture shows them.
import { Mesh } from "three";
import { describe, expect, it, vi } from "vitest";
import { createCampaign } from "../sim";
import { ASTRONAUT_LENGTH, astronautAdded, astronautAt, astronautMoved, astronautRemoved, astronautSet, astronautTurned, MOST_ASTRONAUTS, POSES, REACH, type Astronaut } from "./cameraAstronauts";
import { buildAstronaut } from "./cameraFigures";
import { materials } from "./cameraKit";
import { cameraPlan } from "./cameraPlan";
import { blocked, firstView, lookedRound, pictureAxes, tilted, type Viewpoint } from "./viewpoint";

const plan = cameraPlan(createCampaign(7));
const front = firstView(plan);
const add = (all: Astronaut[] = [], v: Viewpoint = front) => astronautAdded(all, v, plan)!;
const six = (): Astronaut[] => {
  let all: Astronaut[] = [];
  for (let i = 0; i < MOST_ASTRONAUTS; i++) all = add(all).all;
  return all;
};
const gap = (a: Astronaut, b: Astronaut) => Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y, a.at.z - b.at.z);
const clear = (a: Astronaut) => !blocked(a.at, plan, REACH);

describe("astronauts outside (#347)", () => {
  it("can be placed up to six, each apart from the rest, facing the camera, and out of the hulls", () => {
    const all = six();
    expect(all.map((a) => a.id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(all.every(clear)).toBe(true);
    for (const a of all) for (const b of all) if (a !== b) expect(gap(a, b)).toBeGreaterThan(ASTRONAUT_LENGTH);
    expect(all[0]!.round).toBe(front.round);
    expect(astronautAdded(all, front, plan)).toBeNull();
    // Someone taken away leaves room, and their number.
    expect(add(astronautRemoved(all, 3)).id).toBe(3);
  });

  it("can't be left inside a hull, wherever they're dragged from any side", () => {
    for (const round of [0, 1, 2.5, 4]) {
      const v = lookedRound(front, round, 0.2, plan);
      let all = add([], v).all;
      for (let i = 0; i < 120; i++) {
        all = astronautMoved(all, 1, { right: Math.sin(i * 1.7) * 0.2, up: Math.cos(i * 2.3) * 0.12, nearer: Math.sin(i) * 0.8 - 0.3 }, v, plan);
        expect(clear(all[0]!), `move ${i}`).toBe(true);
      }
    }
  });

  it("moves with the pointer, whichever way the camera is turned and tilted", () => {
    const v = tilted(lookedRound(front, 0.7, 0.2, plan), 0.5, plan);
    // Well off to one side, in open space.
    const [start] = astronautMoved(add([], v).all, 1, { up: 0.42, nearer: 1 }, v, plan);
    expect(astronautAt([start!], 0, 0, v, plan)).toBeUndefined();
    const [moved] = astronautMoved([start!], 1, { right: 0.1, up: 0.05 }, v, plan);
    const { right, up, back } = pictureAxes(v);
    const by = { x: moved!.at.x - start!.at.x, y: moved!.at.y - start!.at.y, z: moved!.at.z - start!.at.z };
    const along = (a: typeof by) => by.x * a.x + by.y * a.y + by.z * a.z;
    expect(along(right)).toBeCloseTo(along(up) * 2);
    expect(along(right)).toBeGreaterThan(0);
    expect(along(back)).toBeCloseTo(0);
  });

  it("is picked by a click on them, and not through a hull", () => {
    const all = add().all;
    // The first is placed in the middle of the picture.
    expect(astronautAt(all, 0, 0, front, plan)?.id).toBe(1);
    expect(astronautAt(all, 0.3, 0.3, front, plan)).toBeUndefined();
    const hull = plan.modules.reduce((a, b) => (a.reach > b.reach ? a : b));
    const under = [{ ...all[0]!, at: { x: hull.x - plan.centre.x, y: -hull.reach - 0.5, z: hull.z - plan.centre.z } }];
    const above: Viewpoint = { ...front, target: { ...under[0]!.at, y: 0 }, above: 1.5, tilt: 0 };
    expect(astronautAt(under, 0, 0, above, plan)).toBeUndefined();
    expect(astronautAt(under, 0, 0, { ...above, above: -1.5 }, plan)?.id).toBe(1);
  });

  it("turns, changes pose and stripes, one at a time", () => {
    const all = six();
    const after = astronautSet(astronautTurned(all, 2, { round: 0.5, lean: 0.2, tip: -0.1 }), 2, { pose: "arms-out", striped: true });
    expect(after[1]).toMatchObject({ round: all[1]!.round + 0.5, lean: 0.2, pose: "arms-out", striped: true, at: all[1]!.at });
    expect(after.filter((_, i) => i !== 1)).toEqual(all.filter((_, i) => i !== 1));
  });

  it("whatever their pose, the figure as built stays within the room kept from a hull", () => {
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => ({}) }) });
    for (const id of Object.keys(POSES) as (keyof typeof POSES)[]) {
      let far = 0;
      buildAstronaut(materials(), { pose: id, striped: true }).traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const at = o.geometry.getAttribute("position");
        for (let i = 0; i < at.count; i++) far = Math.max(far, Math.hypot(at.getX(i), at.getY(i), at.getZ(i)));
      });
      expect(far, id).toBeLessThan(REACH + 0.01);
      expect(far, id).toBeGreaterThan(ASTRONAUT_LENGTH / 2 - 0.02);
    }
    vi.unstubAllGlobals();
    // The camera keeps further off than this, so there's always somewhere to put them.
    expect(REACH).toBeLessThan(0.35);
  });
});
