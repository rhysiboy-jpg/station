// How someone holds themselves (#384), and which side of them is seen (#395): floating, working with
// their hands, gliding, and anything between two of those. A figure is upright round its middle, about
// 106 units head to toe, x to its own left as it faces us, y down to its feet, z out of its chest. A
// pose says which way each piece of a limb points, so arms and legs keep their length however they
// bend; `seen` is how that looks from above. No Pixi.

type Vector = readonly [x: number, y: number, z: number];
/** Which way the upper arm and the forearm point, or the thigh and the shin. */
type Bend = readonly [Vector, Vector];
export interface Pose {
  arms: readonly [Bend, Bend];
  legs: readonly [Bend, Bend];
  /** Their chin to their chest, and their head turned to one side, in radians. */
  nod: number;
  turn: number;
  /** Which side of them is seen: 0 their chest, a quarter turn their side, half a turn their back. */
  roll: number;
}

const unit = ([x, y, z]: Vector): Vector => {
  const long = Math.hypot(x, y, z) || 1;
  return [x / long, y / long, z / long];
};
const bend = (a: Vector, b: Vector): Bend => [unit(a), unit(b)];
const pose = (left: Bend, right: Bend, leftLeg: Bend, rightLeg: Bend, nod = 0, turn = 0): Pose => ({ arms: [left, right], legs: [leftLeg, rightLeg], nod, turn, roll: 0 });
const mirrored = ([a, b]: Bend): Bend => [[-a[0], a[1], a[2]], [-b[0], b[1], b[2]]];
/** The same on both sides. */
const even = (arm: Bend, leg: Bend, nod = 0): Pose => pose(mirrored(arm), arm, mirrored(leg), leg, nod);

/** The bend a body settles into with no weight on it. */
const NEUTRAL = even(bend([0.5, 0.7, 0.5], [-0.25, 0, 1]), bend([0.2, 0.8, 0.6], [0.05, 0.85, -0.55]));
const LOOSE = pose(bend([-0.8, 0.5, 0.35], [-0.1, 0.5, 0.9]), bend([0.5, 0.8, 0.3], [0.1, 0.2, 1]), bend([-0.25, 0.9, 0.35], [-0.05, 0.8, -0.6]), bend([0.3, 0.55, 0.8], [0, 0.95, -0.35]), 0.1, 0.5);
const CURLED = even(bend([0.35, 0.65, 0.7], [-0.45, 0.25, 0.75]), bend([0.22, -0.1, 1], [0, 0.95, -0.15]), 0.45);
const CROSSED = even(bend([0.45, 0.85, 0.3], [-0.2, 0.35, 0.9]), bend([0.8, 0.35, 0.55], [-0.95, 0.35, 0.05]));
/** One hand on a wall past their head. */
const HOLDING = pose(bend([-0.35, -0.85, 0.35], [0, -0.9, 0.4]), bend([0.45, 0.8, 0.25], [-0.1, 0.4, 0.9]), bend([-0.15, 0.95, 0.3], [-0.1, 0.75, -0.65]), bend([0.2, 0.75, 0.65], [0.05, 0.8, -0.6]), -0.1, -0.4);
/** Ways to rest. The last needs a wall to hold. */
const REST = [LOOSE, CURLED, CROSSED, HOLDING] as const;
export const RESTS = REST.length;
export const HOLDS_ON = 3;
/** Saying something with a hand, one hand then the other. */
const TALK = [
  pose(bend([-0.4, 0.85, 0.4], [0.2, 0, 1]), bend([0.45, 0.45, 0.8], [0.3, -0.65, 0.7]), NEUTRAL.legs[0], NEUTRAL.legs[1]),
  pose(bend([-0.45, 0.6, 0.65], [-0.2, -0.3, 0.95]), bend([0.45, 0.85, 0.35], [-0.1, 0.1, 1]), NEUTRAL.legs[0], NEUTRAL.legs[1], 0.15),
] as const;
/** Hands out past the head, to the part, one then the other. */
const WORK = [
  pose(bend([-0.5, -0.85, 0.35], [0.2, -0.95, 0.2]), bend([0.6, -0.65, 0.45], [-0.1, -0.85, 0.45]), bend([-0.25, 0.9, 0.4], [0, 0.75, -0.65]), bend([0.25, 0.8, 0.55], [0, 0.85, -0.55]), -0.1),
  pose(bend([-0.6, -0.6, 0.45], [0.1, -0.85, 0.5]), bend([0.5, -0.85, 0.35], [-0.25, -0.95, 0.2]), bend([-0.25, 0.85, 0.5], [0, 0.8, -0.6]), bend([0.25, 0.85, 0.45], [0, 0.8, -0.6]), 0.1),
] as const;
/** Knees drawn up to push off, and hands out ahead. */
export const pushingOff = even(bend([0.45, -0.8, 0.4], [-0.3, -0.95, 0.1]), bend([0.35, 0.15, 0.95], [0, 0.85, -0.55]), -0.3);
/** Coasting, one arm ahead and then the other. */
const GLIDE = [
  pose(bend([-0.25, -0.95, 0.2], [0.15, -1, 0.05]), bend([0.35, 0.9, 0.1], [0.05, 0.95, 0.2]), bend([-0.08, 1, 0.05], [0, 0.95, -0.3]), bend([0.1, 1, 0.12], [0.03, 0.95, -0.2]), -0.45),
  pose(bend([-0.35, 0.9, 0.1], [-0.05, 0.95, 0.2]), bend([0.25, -0.95, 0.2], [-0.15, -1, 0.05]), bend([-0.1, 1, 0.12], [-0.03, 0.95, -0.2]), bend([0.08, 1, 0.05], [0, 0.95, -0.3]), -0.45),
] as const;
/** In a sleeping bag: arms loose in front, legs together. */
const SLEEP = [
  even(bend([0.45, 0.65, 0.6], [-0.35, -0.5, 0.8]), bend([0.1, 0.95, 0.3], [0, 0.95, -0.3])),
  even(bend([0.48, 0.6, 0.65], [-0.35, -0.35, 0.9]), bend([0.1, 0.95, 0.33], [0, 0.95, -0.33])),
] as const;
/** Against an Exercise kit, its bar at the shoulders: squatting, and standing with it pushed up. */
const EXERCISE = [
  even(bend([0.45, 0.6, 0.65], [0.05, -0.75, 0.65]), bend([0.25, 0.05, 1], [0, 0.88, -0.48])),
  even(bend([0.45, -0.55, 0.7], [0, -0.85, 0.5]), bend([0.15, 1, 0.12], [0, 1, -0.05])),
] as const;
/** Hand over hand along a rail, legs trailing: one reach for every so far gone, so the hands keep still on the hull while the body passes them. */
const CLIMB = [
  pose(bend([-0.25, -0.95, 0.2], [0.1, -1, 0.1]), bend([0.75, 0, 0.65], [-0.2, -0.15, 0.95]), bend([-0.15, 0.95, 0.3], [-0.05, 0.9, -0.4]), bend([0.12, 1, 0.15], [0, 0.95, -0.25])),
  pose(bend([-0.75, 0, 0.65], [0.2, -0.15, 0.95]), bend([0.25, -0.95, 0.2], [-0.1, -1, 0.1]), bend([-0.12, 1, 0.15], [0, 0.95, -0.25]), bend([0.15, 0.95, 0.3], [0.05, 0.9, -0.4])),
] as const;
const REACH = 13;

const mixed = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Part of the way round from one angle to another, the short way. */
export const turned = (a: number, b: number, t: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const swung = (a: Vector, b: Vector, t: number): Vector => unit([mixed(a[0], b[0], t), mixed(a[1], b[1], t), mixed(a[2], b[2], t)]);
const limb = (a: Bend, b: Bend, t: number): Bend => [swung(a[0], b[0], t), swung(a[1], b[1], t)];
/** `t` of the way from one pose to another. */
export const blend = (a: Pose, b: Pose, t: number): Pose =>
  t <= 0
    ? a
    : t >= 1
      ? b
      : { arms: [limb(a.arms[0], b.arms[0], t), limb(a.arms[1], b.arms[1], t)], legs: [limb(a.legs[0], b.legs[0], t), limb(a.legs[1], b.legs[1], t)], nod: mixed(a.nod, b.nod, t), turn: mixed(a.turn, b.turn, t), roll: turned(a.roll, b.roll, t) };

/** From 0 to 1 and gently at both ends. */
export const ease = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** Back and forth between 0 and 1, `rate` radians a second. */
const sway = (seconds: number, rate: number, own: number): number => ease(Math.sin(seconds * rate + own) * 0.5 + 0.5);
const wave = (seconds: number, rate: number, own: number): number => Math.sin(seconds * rate + own);

const BACK = Math.PI;
/** Turned nearly side on, to the one side of them or the other. */
const SIDE = Math.PI / 2;

// Each at this moment: `own` is what sets this person apart.
/** Off duty, resting in this way, and slowly rolling. Whoever holds a wall keeps to one side. */
export const floating = (way: number, seconds: number, own: number): Pose => {
  const rest = REST[way] ?? LOOSE;
  const roll = way === HOLDS_ON ? -0.6 + 0.3 * wave(seconds, 0.23, own) : own + 0.8 * wave(seconds, 0.23, own);
  return { ...blend(rest, NEUTRAL, 0.55 * sway(seconds, 0.4, own)), turn: 0.5 * wave(seconds, 0.53, own * 1.7), roll };
};
/** Saying something, and listening, to someone on this side of them. */
export const talking = (seconds: number, own: number, side: 1 | -1): Pose => ({ ...blend(blend(TALK[0], TALK[1], sway(seconds, 1.7, own)), NEUTRAL, sway(seconds, 0.6, own) * 0.8), roll: side * (SIDE - 0.35) });
export const working = (seconds: number, own: number): Pose => ({ ...blend(WORK[0], WORK[1], sway(seconds, 3.1, own)), turn: 0.18 * wave(seconds, 0.9, own), roll: BACK - 0.25 + 0.2 * wave(seconds, 0.6, own) });
/** Working on the outside, side on, with the part on this side of them: their visor shows, and their pack. */
export const workingOutside = (seconds: number, own: number, side: 1 | -1): Pose => ({ ...working(seconds, own), roll: side * (0.95 + 0.2 * wave(seconds, 0.6, own)) });
export const gliding = (seconds: number, own: number): Pose => ({ ...blend(GLIDE[0], GLIDE[1], sway(seconds, 0.9, own)), roll: BACK });
export const asleep = (seconds: number, own: number): Pose => ({ ...blend(SLEEP[0], SLEEP[1], sway(seconds, 0.5, own)), turn: 0.3, roll: 0.12 * wave(seconds, 0.3, own) });
/** With the kit to this side of them. */
export const exercising = (seconds: number, own: number, side: 1 | -1): Pose => ({ ...blend(EXERCISE[0], EXERCISE[1], sway(seconds, 2.4, own)), roll: side * (SIDE - 0.12) });
export const climbing = (gone: number): Pose => ({ ...blend(CLIMB[0], CLIMB[1], ease(Math.abs(((gone / REACH) % 2) - 1))), roll: 2.3 });

// ---------- how it looks from above

/** Where a joint is seen, and how near it is to us. */
export type Joint = readonly [x: number, y: number, z: number];
/** Shoulder, elbow and hand, or hip, knee, ankle and toes. */
export type Limb = readonly Joint[];
export type Side = 0 | 1;
/** A part of someone to be drawn, over whatever came before it. */
export type Piece = "chest" | "head" | "pack" | `${"upper" | "fore" | "thigh" | "shin" | "foot"}${Side}`;
export interface Seen {
  arms: readonly [Limb, Limb];
  legs: readonly [Limb, Limb];
  /** Everything there is to draw, the furthest from us first. */
  order: Piece[];
}

export const LONG = { upper: 15, fore: 13.5, thigh: 20, shin: 19, foot: 6.5 } as const;
const SHOULDER = [11.5, -20] as const;
const HIP = [5.8, 11] as const;
/** How far behind them a spacesuit's pack is. */
const PACK = 14;

/** Someone in this pose as they're seen from above, their arms and legs this much further apart. */
export function seen({ arms, legs, roll }: Pose, wide = 1): Seen {
  const [cos, sin] = [Math.cos(roll), Math.sin(roll)];
  const from = ([x, y, z]: Vector): Joint => [(x * cos + z * sin) * wide, y, z * cos - x * sin];
  const on = (a: Vector, way: Vector, long: number): Vector => [a[0] + way[0] * long, a[1] + way[1] * long, a[2] + way[2] * long];
  const layers: { z: number; pieces: Piece[] }[] = [
    { z: 0, pieces: ["chest"] },
    { z: 0.5, pieces: ["head"] },
    { z: -PACK * cos, pieces: ["pack"] },
  ];
  const arm = (i: Side): Limb => {
    const shoulder: Vector = [i ? SHOULDER[0] : -SHOULDER[0], SHOULDER[1], 0];
    const elbow = on(shoulder, arms[i][0], LONG.upper);
    const [a, b, c] = [from(shoulder), from(elbow), from(on(elbow, arms[i][1], LONG.fore))];
    layers.push({ z: b[2] * 0.6 + c[2] * 0.4 + a[2] * 0.6, pieces: c[2] >= a[2] ? [`upper${i}`, `fore${i}`] : [`fore${i}`, `upper${i}`] });
    return [a, b, c];
  };
  const leg = (i: Side): Limb => {
    const hip: Vector = [i ? HIP[0] : -HIP[0], HIP[1], 0];
    const knee = on(hip, legs[i][0], LONG.thigh);
    const ankle = on(knee, legs[i][1], LONG.shin);
    const [sx, sy, sz] = legs[i][1];
    const [a, b, c, d] = [from(hip), from(knee), from(ankle), from(on(ankle, unit([sx * 0.5, sy * 0.75 + 0.1, sz * 0.5 + 0.75]), LONG.foot))];
    const lower: Piece[] = d[2] < c[2] ? [`foot${i}`, `shin${i}`] : [`shin${i}`, `foot${i}`];
    layers.push({ z: (a[2] + b[2] + c[2]) / 3 + (b[2] > 4 ? 3 : -3), pieces: c[2] >= a[2] + 2 && c[2] > b[2] ? [`thigh${i}`, ...lower] : [...lower, `thigh${i}`] });
    return [a, b, c, d];
  };
  const limbs = { arms: [arm(0), arm(1)] as const, legs: [leg(0), leg(1)] as const };
  return { ...limbs, order: layers.sort((a, b) => a.z - b.z).flatMap((l) => l.pieces) };
}
