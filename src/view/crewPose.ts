// How someone holds their arms and legs (#384): floating, working with their
// hands, pushing off and gliding, and anything between two of those. In a
// figure's own units: upright round its middle, about 106 head to toe. No Pixi.

type Joint = readonly [x: number, y: number];
/** Shoulder, elbow and hand, or hip, knee and foot. */
export type Limb = readonly [Joint, Joint, Joint];
export interface Pose {
  arms: readonly [Limb, Limb];
  legs: readonly [Limb, Limb];
  /** How far round their head is turned. */
  head: number;
}

const pose = (left: [Joint, Joint], right: [Joint, Joint], leftLeg: [Joint, Joint], rightLeg: [Joint, Joint]): Pose => ({
  arms: [[[-11, -20], ...left], [[11, -20], ...right]],
  legs: [[[-5.5, 12], ...leftLeg], [[5.5, 12], ...rightLeg]],
  head: 0,
});

/** Ways to float, the relaxed bend a body takes with no weight on it: each person drifts between one of the first two and the third. */
const REST = [
  pose([[-19, -7], [-12, 5]], [[20, -8], [21, 6]], [[-10, 31], [-5, 50]], [[12, 29], [9, 49]]),
  pose([[-20, -9], [-22, 6]], [[19, -7], [11, 4]], [[-8, 32], [-10, 51]], [[15, 27], [8, 43]]),
  pose([[-22, -12], [-24, 3]], [[21, -11], [15, -1]], [[-9, 29], [-13, 46]], [[13, 28], [6, 43]]),
] as const;
/** Hands out past the head, to the part, one then the other. */
const WORK = [
  pose([[-21, -36], [-13, -57]], [[20, -36], [14, -50]], [[-9, 30], [-7, 48]], [[12, 28], [13, 46]]),
  pose([[-20, -34], [-15, -49]], [[21, -37], [10, -58]], [[-10, 29], [-10, 47]], [[11, 29], [10, 48]]),
] as const;
/** Knees drawn up to push off, and hands out ahead. */
const PUSH = pose([[-19, -34], [-13, -52]], [[19, -34], [13, -52]], [[-14, 20], [-7, 33]], [[14, 20], [7, 33]]);
/** Coasting, one arm ahead and then the other. */
const GLIDE = [
  pose([[-16, -38], [-9, -56]], [[17, -8], [14, 8]], [[-6, 33], [-5, 53]], [[7, 32], [8, 52]]),
  pose([[-17, -8], [-14, 8]], [[16, -38], [9, -56]], [[-7, 32], [-8, 52]], [[6, 33], [5, 53]]),
] as const;

const mixed = (a: number, b: number, t: number): number => a + (b - a) * t;
const limb = (a: Limb, b: Limb, t: number): Limb => [
  [mixed(a[0][0], b[0][0], t), mixed(a[0][1], b[0][1], t)],
  [mixed(a[1][0], b[1][0], t), mixed(a[1][1], b[1][1], t)],
  [mixed(a[2][0], b[2][0], t), mixed(a[2][1], b[2][1], t)],
];
/** `t` of the way from one pose to another. */
export const blend = (a: Pose, b: Pose, t: number): Pose =>
  t <= 0 ? a : t >= 1 ? b : { arms: [limb(a.arms[0], b.arms[0], t), limb(a.arms[1], b.arms[1], t)], legs: [limb(a.legs[0], b.legs[0], t), limb(a.legs[1], b.legs[1], t)], head: mixed(a.head, b.head, t) };

/** From 0 to 1 and gently at both ends. */
export const ease = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** Back and forth between 0 and 1, `rate` radians a second. */
const sway = (seconds: number, rate: number, own: number): number => ease(Math.sin(seconds * rate + own) * 0.5 + 0.5);

/** Off duty, at this moment: `way` is which of the ways to float is theirs, and `own` what sets them apart. */
export const floating = (way: number, seconds: number, own: number): Pose => ({ ...blend(REST[way % 2]!, REST[2], sway(seconds, 0.8, own)), head: Math.sin(seconds * 0.53 + own * 1.7) * 0.4 });
export const working = (seconds: number, own: number): Pose => ({ ...blend(WORK[0], WORK[1], sway(seconds, 3.1, own)), head: Math.sin(seconds * 0.9 + own) * 0.18 });
export const gliding = (seconds: number, own: number): Pose => blend(GLIDE[0], GLIDE[1], sway(seconds, 0.9, own));
/** In a sleeping bag: arms loose in front, legs together. */
const SLEEP = [
  pose([[-17, -8], [-6, -12]], [[17, -8], [7, -9]], [[-5, 31], [-4, 49]], [[5, 31], [4, 49]]),
  pose([[-18, -9], [-8, -15]], [[18, -9], [9, -12]], [[-5, 30], [-4, 48]], [[5, 30], [4, 48]]),
] as const;
export const asleep = (seconds: number, own: number): Pose => ({ ...blend(SLEEP[0], SLEEP[1], sway(seconds, 0.5, own)), head: 0.12 });
/** Pulling against an Exercise kit: arms out and knees bent, then both drawn in and straight. */
const EXERCISE = [
  pose([[-17, -39], [-9, -57]], [[17, -39], [9, -57]], [[-17, 25], [-8, 38]], [[17, 25], [8, 38]]),
  pose([[-26, -14], [-14, -31]], [[26, -14], [14, -31]], [[-7, 33], [-6, 53]], [[7, 33], [6, 53]]),
] as const;
export const exercising = (seconds: number, own: number): Pose => blend(EXERCISE[0], EXERCISE[1], sway(seconds, 2.4, own));
export const pushingOff = PUSH;
/** Hand over hand along a rail, legs trailing: one reach for every so far gone, so the hands keep still on the hull while the body passes them. */
const CLIMB = [
  pose([[-17, -40], [-10, -59]], [[20, -22], [13, -33]], [[-8, 31], [-10, 50]], [[7, 32], [4, 51]]),
  pose([[-20, -22], [-13, -33]], [[17, -40], [10, -59]], [[-7, 32], [-4, 51]], [[8, 31], [10, 50]]),
] as const;
const REACH = 13;
export const climbing = (gone: number): Pose => blend(CLIMB[0], CLIMB[1], ease(Math.abs(((gone / REACH) % 2) - 1)));
