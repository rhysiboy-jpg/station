// Where Camera mode looks from (#342): a point it looks at, the way round it and above it, how far off, and how
// far it is tilted. Pure: each move gives a new viewpoint, kept clear of the station and of Earth.
import type { OrbitType } from "../sim";
import { equipmentCells, footprintSpan, type CameraPlan } from "./cameraPlan";

export interface Viewpoint {
  /** What it looks at, in the plan's units from the station's middle: x across, y up, z down the grid. */
  target: { x: number; y: number; z: number };
  /** Which way round, in radians: 0 looks up the grid, and more goes anticlockwise seen from above. */
  round: number;
  /** How far above the station it looks from, in radians: below 0, from underneath. */
  above: number;
  distance: number;
  /** How far the camera is tilted, in radians, clockwise. */
  tilt: number;
}

/** The camera's angle of view from top to bottom, in degrees. */
export const FIELD_OF_VIEW = 40;
const CLOSEST = 1.6;
/** Never quite straight up or down, where round has no meaning. */
const STEEPEST = (88 * Math.PI) / 180;
/** Room kept between the camera and a hull. */
const CLEAR = 0.35;

/** How far below the station Earth's surface is: further for a bigger station, so it never looks tiny beside it. */
export const earthBelow = (plan: Pick<CameraPlan, "radius">): number => Math.max(34, plan.radius * 3);
const furthest = (plan: CameraPlan): number => Math.max(16, plan.radius * 4);

/** The first view of a station, and what Reset goes back to: all of it, from above and to one side. In geostationary orbit, from high enough to see Earth, far below. */
export function firstView(plan: CameraPlan, orbit: OrbitType = "LEO"): Viewpoint {
  // Seen from above, all its length shows.
  const share = orbit === "GEO" ? 1.05 : 0.72;
  const distance = Math.max(5, (plan.radius * share) / Math.tan((FIELD_OF_VIEW * Math.PI) / 360) + 1);
  return kept({ target: { x: 0, y: 0, z: 0 }, round: 0.62, above: orbit === "GEO" ? 1.34 : 0.42, distance, tilt: 0 }, plan);
}

/** Where the camera is, from the station's middle. */
export function eyeOf({ target, round, above, distance }: Viewpoint): { x: number; y: number; z: number } {
  return {
    x: target.x + Math.sin(round) * Math.cos(above) * distance,
    y: target.y + Math.sin(above) * distance,
    z: target.z + Math.cos(round) * Math.cos(above) * distance,
  };
}

/** Looks round: `across` and `up` in radians. */
export const lookedRound = (v: Viewpoint, across: number, up: number, plan: CameraPlan): Viewpoint => kept({ ...v, round: v.round + across, above: v.above + up }, plan);

/** The ways right and up in the picture, and back towards the camera, as it's turned and tilted. */
export function pictureAxes({ round, above, tilt }: Viewpoint): Record<"right" | "up" | "back", Viewpoint["target"]> {
  const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
  const across = { x: Math.cos(round), y: 0, z: -Math.sin(round) };
  const over = { x: -Math.sin(round) * Math.sin(above), y: Math.cos(above), z: -Math.cos(round) * Math.sin(above) };
  const mix = (p: number, q: number) => ({ x: across.x * p + over.x * q, y: across.y * p + over.y * q, z: across.z * p + over.z * q });
  return { right: mix(c, -s), up: mix(s, c), back: { x: Math.sin(round) * Math.cos(above), y: Math.sin(above), z: Math.cos(round) * Math.cos(above) } };
}

/** Moves sideways and up in the picture, by shares of its height, at any zoom. */
export function moved(v: Viewpoint, right: number, up: number, plan: CameraPlan): Viewpoint {
  const size = 2 * v.distance * Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
  const { target } = v;
  const axes = pictureAxes(v);
  const at = (axis: "x" | "y" | "z") => target[axis] + (axes.right[axis] * right + axes.up[axis] * up) * size;
  return kept(
    {
      ...v,
      target: { x: at("x"), y: at("y"), z: at("z") },
    },
    plan,
  );
}

/** Zooms: a factor over 1 comes closer. */
export const zoomed = (v: Viewpoint, factor: number, plan: CameraPlan): Viewpoint => kept({ ...v, distance: v.distance / factor }, plan);

/** Tilts the camera, in radians clockwise, all the way round if wanted. */
export function tilted(v: Viewpoint, by: number, plan: CameraPlan): Viewpoint {
  const turn = 2 * Math.PI;
  const tilt = (((v.tilt + by + Math.PI) % turn) + turn) % turn;
  return kept({ ...v, tilt: tilt - Math.PI }, plan);
}

const within = (n: number, least: number, most: number): number => Math.min(most, Math.max(least, n));

/** Whether a point, from the station's middle, is inside a module or a piece of equipment, or this near it. */
export function blocked(at: Viewpoint["target"], plan: CameraPlan, clear: number): boolean {
  const [x, z] = [at.x + plan.centre.x, at.z + plan.centre.z];
  const reach = 0.5 + clear;
  if (Math.abs(at.y) < reach && plan.equipment.some((e) => equipmentCells(e).some((c) => Math.abs(x - c.x) < reach && Math.abs(z - c.z) < reach))) return true;
  return plan.modules.some((m) => {
    const span = footprintSpan(m);
    return Math.abs(at.y) < m.reach + clear && x > span.x[0] - clear && x < span.x[1] + clear && z > span.z[0] - clear && z < span.z[1] + clear;
  });
}

/** Kept in range: near the station, but out of it, and above Earth. */
function kept(v: Viewpoint, plan: CameraPlan): Viewpoint {
  const room = plan.radius + 2;
  const target = { x: within(v.target.x, -room, room), y: within(v.target.y, -room, room), z: within(v.target.z, -room, room) };
  const most = furthest(plan);
  let distance = within(v.distance, CLOSEST, most);
  const safe = (d: number): Viewpoint => {
    // From underneath, no lower than part of the way down to Earth.
    const lowest = Math.asin(within((-0.6 * earthBelow(plan) - target.y) / d, -1, 1));
    return { target, round: v.round, above: within(v.above, Math.max(-STEEPEST, lowest), STEEPEST), distance: d, tilt: v.tilt };
  };
  while (distance < most && blocked(eyeOf(safe(distance)), plan, CLEAR)) distance = Math.min(most, distance + 0.1);
  return safe(distance);
}
