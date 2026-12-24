// The astronauts a player places outside in Camera mode (#347): where each is, how they're turned, and their pose.
// They're for the picture only. Pure: each change gives a new list, and keeps everyone out of the hulls.
import type { CameraPlan } from "./cameraPlan";
import { blocked, eyeOf, FIELD_OF_VIEW, pictureAxes, type Viewpoint } from "./viewpoint";

type Point = Viewpoint["target"];

export interface Astronaut {
  /** 1 to 6: what the player knows them by. */
  id: number;
  pose: PoseId;
  /** Red stripes on their suit, as one of each pair has in the game. */
  striped: boolean;
  /** Their middle, from the station's. */
  at: Point;
  /** Which way they face, in radians: 0 is down the grid. Then how far they lean back, and how far they're tipped to one side. */
  round: number;
  lean: number;
  tip: number;
}

/** As many as there can be. */
export const MOST_ASTRONAUTS = 6;
/** Head to toe, in cells: as long as the game draws a spacewalker. */
export const ASTRONAUT_LENGTH = 26 / 48;
/** The poses below are drawn this long, with this much of it below their middle's origin. */
export const POSE_LENGTH = 1.52;
export const POSE_RISE = 0.17;

/** Each pose as a body of its own: shoulder, elbow and hand, then hip, knee and foot, for the left side and the right. x is to their left, y towards their head, and z ahead. */
type Limb = [Vec, Vec, Vec];
type Vec = [number, number, number];
export type PoseId = keyof typeof POSES;
const LEFT = { shoulder: [0.24, 0.16, 0] as Vec, hip: [0.115, -0.24, 0] as Vec };
const RIGHT = { shoulder: [-0.24, 0.16, 0] as Vec, hip: [-0.115, -0.24, 0] as Vec };
const pose = (name: string, arms: [[Vec, Vec], [Vec, Vec]], legs: [[Vec, Vec], [Vec, Vec]]) => ({
  name,
  arms: [[LEFT.shoulder, ...arms[0]], [RIGHT.shoulder, ...arms[1]]] as [Limb, Limb],
  legs: [[LEFT.hip, ...legs[0]], [RIGHT.hip, ...legs[1]]] as [Limb, Limb],
});
/** Knees a little bent and feet behind, as they hang in microgravity. */
const FLOAT: [[Vec, Vec], [Vec, Vec]] = [[[0.15, -0.55, 0.13], [0.16, -0.86, -0.02]], [[-0.17, -0.53, 0.17], [-0.17, -0.82, -0.05]]];
export const POSES = {
  floating: pose("Floating", [[[0.4, 0, 0.1], [0.4, -0.08, 0.36]], [[-0.4, -0.02, 0.08], [-0.37, -0.12, 0.33]]], FLOAT),
  waving: pose("Waving", [[[0.46, 0.26, 0.08], [0.45, 0.48, 0.18]], [[-0.4, -0.02, 0.08], [-0.37, -0.14, 0.32]]], FLOAT),
  working: pose("Working", [[[0.36, -0.02, 0.22], [0.17, 0.06, 0.46]], [[-0.36, 0, 0.24], [-0.15, 0.12, 0.47]]], [[[0.16, -0.5, 0.2], [0.16, -0.76, 0]], [[-0.16, -0.52, 0.16], [-0.17, -0.8, -0.04]]]),
  reaching: pose("Reaching", [[[0.34, 0.42, 0.1], [0.28, 0.55, 0.2]], [[-0.4, -0.04, 0], [-0.42, -0.3, 0.1]]], [[[0.13, -0.58, 0.02], [0.14, -0.9, -0.08]], [[-0.15, -0.54, 0.12], [-0.15, -0.8, -0.1]]]),
  "arms-out": pose("Arms out", [[[0.5, 0.08, 0.06], [0.74, 0.02, 0.2]], [[-0.5, 0.08, 0.06], [-0.74, 0.02, 0.2]]], [[[0.15, -0.58, 0.07], [0.17, -0.9, 0.02]], [[-0.15, -0.58, 0.07], [-0.17, -0.9, 0.02]]]),
} as const;

/** The furthest any pose reaches from its middle, glove or boot and all: the room kept from a hull, so that no way of turning puts them into it. */
const GLOVE = 0.15;
export const REACH = (Math.max(...Object.values(POSES).flatMap(({ arms, legs }) => [...arms, ...legs].flat().map(([x, y, z]) => Math.hypot(x, y + POSE_RISE, z)))) + GLOVE) * (ASTRONAUT_LENGTH / POSE_LENGTH);

const plus = (a: Point, b: Point, by: number): Point => ({ x: a.x + b.x * by, y: a.y + b.y * by, z: a.z + b.z * by });
const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const within = (n: number, most: number): number => Math.min(most, Math.max(-most, n));

/** The nearest place to this one with room for an astronaut, towards the camera, so that they come out in front of a hull and not behind it. */
function clearOf(at: Point, v: Viewpoint, plan: CameraPlan, others: Astronaut[] = []): Point {
  const room = plan.radius + 2;
  const start = { x: within(at.x, room), y: within(at.y, room), z: within(at.z, room) };
  const eye = eyeOf(v);
  const off = far(eye, start);
  const free = (p: Point) => !blocked(p, plan, REACH) && others.every((o) => far(o.at, p) > ASTRONAUT_LENGTH);
  if (off > 0) {
    const way = { x: (eye.x - start.x) / off, y: (eye.y - start.y) / off, z: (eye.z - start.z) / off };
    for (let d = 0; d < off; d += 0.04) if (free(plus(start, way, d))) return plus(start, way, d);
  }
  // The camera is never in a hull itself, but it may be nearer than this to one: straight up is always clear.
  let up = start;
  while (!free(up)) up = plus(up, { x: 0, y: 1, z: 0 }, 0.1);
  return up;
}

/** One more, in the middle of the picture, in front of whatever is there and facing the camera; or the same list, if it's full. */
export function astronautAdded(all: Astronaut[], v: Viewpoint, plan: CameraPlan): { all: Astronaut[]; id: number } | null {
  if (all.length >= MOST_ASTRONAUTS) return null;
  let id = 1;
  while (all.some((a) => a.id === id)) id++;
  const { right } = pictureAxes(v);
  // Each beside the last, not on top.
  const at = clearOf(plus(v.target, right, (id % 2 === 0 ? -1 : 1) * Math.floor(id / 2) * ASTRONAUT_LENGTH * 1.3), v, plan, all);
  const poses = Object.keys(POSES) as PoseId[];
  return { all: [...all, { id, pose: poses[(id - 1) % poses.length]!, striped: id % 2 === 1, at, round: v.round, lean: 0, tip: id % 2 === 1 ? 0.25 : -0.3 }], id };
}

const changed = (all: Astronaut[], id: number, change: (a: Astronaut) => Partial<Astronaut>): Astronaut[] => all.map((a) => (a.id === id ? { ...a, ...change(a) } : a));
export const astronautSet = (all: Astronaut[], id: number, to: Partial<Pick<Astronaut, "pose" | "striped">>): Astronaut[] => changed(all, id, () => to);
export const astronautRemoved = (all: Astronaut[], id: number): Astronaut[] => all.filter((a) => a.id !== id);

/** Moved right and up in the picture by shares of its height, staying under the pointer, and nearer the camera by cells. */
export function astronautMoved(all: Astronaut[], id: number, by: { right?: number; up?: number; nearer?: number }, v: Viewpoint, plan: CameraPlan): Astronaut[] {
  return changed(all, id, ({ at }) => {
    const { right, up, back } = pictureAxes(v);
    const size = 2 * Math.max(0.5, depthOf(at, v)) * Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
    return { at: clearOf(plus(plus(plus(at, right, (by.right ?? 0) * size), up, (by.up ?? 0) * size), back, by.nearer ?? 0), v, plan) };
  });
}

/** Turned, in radians: round to their left, back, and over to their right. */
export const astronautTurned = (all: Astronaut[], id: number, by: { round?: number; lean?: number; tip?: number }): Astronaut[] =>
  changed(all, id, (a) => ({ round: a.round + (by.round ?? 0), lean: a.lean + (by.lean ?? 0), tip: a.tip + (by.tip ?? 0) }));

/** How far in front of the camera a point is. */
function depthOf(at: Point, v: Viewpoint): number {
  const eye = eyeOf(v);
  const { back } = pictureAxes(v);
  return (eye.x - at.x) * back.x + (eye.y - at.y) * back.y + (eye.z - at.z) * back.z;
}

/** The astronaut at this point of the picture, from its middle in shares of its height: the nearest, and not one behind a hull. `finger` is the least it can be missed by. */
export function astronautAt(all: Astronaut[], x: number, y: number, v: Viewpoint, plan: CameraPlan, finger = 0.02): Astronaut | undefined {
  const eye = eyeOf(v);
  const { right, up } = pictureAxes(v);
  const hits = all.flatMap((a) => {
    const depth = depthOf(a.at, v);
    if (depth <= 0.1) return [];
    const size = 2 * depth * Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
    const off = { x: a.at.x - eye.x, y: a.at.y - eye.y, z: a.at.z - eye.z };
    const along = (axis: Point) => (off.x * axis.x + off.y * axis.y + off.z * axis.z) / size;
    if (Math.hypot(along(right) - x, along(up) - y) > Math.max(finger, (ASTRONAUT_LENGTH / 2 / size) * 0.9)) return [];
    // Hulls are round, so their corners are left out.
    for (let i = 1; i < 60; i++) if (blocked(plus(eye, off, i / 60), plan, -0.12)) return [];
    return [{ a, depth }];
  });
  return hits.sort((p, q) => p.depth - q.depth)[0]?.a;
}
