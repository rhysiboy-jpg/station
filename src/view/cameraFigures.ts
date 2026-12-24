// The astronauts outside in Camera mode (#347), in 3D: the game's own spacesuit (crewView.ts), with its bulky white
// limbs, grey boots, gloves and pack, gold visor, and red stripes for one of each pair.
import * as THREE from "three";
import { ASTRONAUT_LENGTH, POSE_LENGTH, POSE_RISE, POSES, type Astronaut } from "./cameraAstronauts";
import { box, chain, cylinder, Kit, move, type Materials } from "./cameraKit";
import { hardware } from "./palette";

const LINE = 0.016;
const Y = new THREE.Vector3(0, 1, 0);

type Vec = readonly [number, number, number];
const at = (v: Vec) => new THREE.Vector3(...v);
/** Lays a shape built along y between two points, at a share of the way. */
function between(a: THREE.Vector3, b: THREE.Vector3, share = 0.5): THREE.Matrix4 {
  const way = b.clone().sub(a).normalize();
  return new THREE.Matrix4().compose(a.clone().lerp(b, share), new THREE.Quaternion().setFromUnitVectors(Y, way), new THREE.Vector3(1, 1, 1));
}
const scaled = (x: number, y: number, z: number) => new THREE.Matrix4().makeScale(x, y, z);

/** One astronaut, facing down the grid with their middle at (0, 0, 0). */
export function buildAstronaut(mat: Materials, { pose, striped }: Pick<Astronaut, "pose" | "striped">): THREE.Group {
  const kit = new Kit();
  const white = mat.plain(hardware.spacesuit);
  const grey = mat.plain(hardware.grey);
  const dark = mat.plain(hardware.ink);
  const red = mat.plain(hardware.suitStripe);
  const size = ASTRONAUT_LENGTH / POSE_LENGTH;
  kit.frame = chain(scaled(size, size, size), move(0, POSE_RISE, 0));

  const limb = (joints: readonly [Vec, Vec, Vec], [top, middle, end]: [number, number, number]): void => {
    const [a, b, c] = joints.map(at) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    for (const [p, q, r, s] of [[a, b, top, middle], [b, c, middle, end]] as const) {
      kit.put(new THREE.CylinderGeometry(s, r, p.distanceTo(q), 20), white, between(p, q), LINE);
      kit.put(new THREE.SphereGeometry(s, 20, 14), white, move(q.x, q.y, q.z), LINE);
    }
    kit.put(new THREE.SphereGeometry(top, 20, 14), white, move(a.x, a.y, a.z), LINE);
    // The bellows of a suit's joints: a fold each side of the bend.
    kit.put(new THREE.TorusGeometry(middle * 0.97, 0.012, 8, 24), grey, chain(between(a, b, 0.86), new THREE.Matrix4().makeRotationX(Math.PI / 2)), 0);
    kit.put(new THREE.TorusGeometry(middle * 0.97, 0.012, 8, 24), grey, chain(between(b, c, 0.16), new THREE.Matrix4().makeRotationX(Math.PI / 2)), 0);
    if (striped) kit.put(cylinder(middle * 1.09, top * 1.05, 0.055), red, between(a, b, 0.52), 0);
  };

  const { arms, legs } = POSES[pose];
  for (const arm of arms) {
    limb(arm, [0.092, 0.078, 0.066]);
    const [elbow, hand] = [at(arm[1]), at(arm[2])];
    const way = hand.clone().sub(elbow).normalize();
    kit.put(cylinder(0.074, 0.074, 0.03), mat.metal(hardware.steel), between(elbow, hand, 0.98), LINE);
    const palm = hand.clone().addScaledVector(way, 0.07);
    kit.put(new THREE.CapsuleGeometry(0.052, 0.05, 6, 14), grey, between(hand, palm, 1), LINE);
    // A thumb, towards the middle.
    kit.put(new THREE.CapsuleGeometry(0.02, 0.045, 4, 10), grey, chain(move(palm.x - Math.sign(arm[0][0]) * 0.055, palm.y, palm.z), between(new THREE.Vector3(), way, 0)), LINE * 0.7);
  }
  for (const leg of legs) {
    limb(leg, [0.125, 0.105, 0.088]);
    const [knee, foot] = [at(leg[1]), at(leg[2])];
    const down = foot.clone().sub(knee).normalize();
    // Toes ahead of the shin, a little pointed.
    const ahead = new THREE.Vector3(0, 0, 1).addScaledVector(down, -down.z).normalize().addScaledVector(down, 0.35).normalize();
    const ankle = foot.clone().addScaledVector(down, 0.05);
    kit.put(cylinder(0.094, 0.098, 0.09), grey, between(foot, ankle, 0.7), LINE);
    const toe = ankle.clone().addScaledVector(ahead, 0.13).addScaledVector(down, 0.02);
    kit.put(new THREE.CapsuleGeometry(0.072, 0.13, 6, 16), grey, between(ankle, toe, 0.5), LINE);
  }

  // The body: a hard chest, a softer waist, and the ring that joins them.
  const oval = scaled(1, 1, 0.8);
  kit.put(new THREE.CapsuleGeometry(0.225, 0.13, 10, 28), white, chain(move(0, 0.08, 0), oval), LINE);
  kit.put(new THREE.CapsuleGeometry(0.19, 0.1, 8, 28), white, chain(move(0, -0.17, 0), oval), LINE);
  kit.put(new THREE.TorusGeometry(0.2, 0.02, 10, 32), grey, chain(move(0, -0.09, 0), oval, new THREE.Matrix4().makeRotationX(Math.PI / 2)), 0.006);

  // The pack that keeps them alive, and the control box on the chest that they read with a mirror.
  kit.put(box(0.42, 0.56, 0.17), grey, move(0, 0.12, -0.25), LINE);
  kit.put(box(0.34, 0.12, 0.15), grey, move(0, 0.45, -0.24), LINE);
  kit.put(box(0.3, 0.34, 0.012), white, move(0, 0.12, -0.34), 0);
  for (const side of [-1, 1]) kit.put(box(0.03, 0.44, 0.012), mat.metal(hardware.steel), move(side * 0.175, 0.12, -0.338), 0);
  kit.put(box(0.24, 0.16, 0.1), grey, move(0, 0.05, 0.2), LINE);
  for (const y of [0.085, 0.035]) kit.put(box(0.08, 0.026, 0.012), dark, move(-0.045, y, 0.252), 0);
  kit.put(cylinder(0.026, 0.026, 0.02), dark, chain(move(0.06, 0.055, 0.252), new THREE.Matrix4().makeRotationX(Math.PI / 2)), 0);

  // The helmet, with its visor down and a lamp each side.
  kit.put(new THREE.TorusGeometry(0.135, 0.026, 10, 32), mat.metal(hardware.steel), chain(move(0, 0.3, 0.01), new THREE.Matrix4().makeRotationX(Math.PI / 2)), 0.008);
  kit.put(new THREE.SphereGeometry(0.178, 36, 26), white, move(0, 0.43, 0), LINE);
  kit.put(new THREE.SphereGeometry(0.15, 36, 26), dark, chain(move(0, 0.425, 0.052), scaled(1.02, 0.92, 0.94)), 0);
  kit.put(new THREE.SphereGeometry(0.15, 36, 26), mat.visor(), chain(move(0, 0.425, 0.064), scaled(0.95, 0.85, 0.95)), 0);
  for (const side of [-1, 1]) {
    kit.put(box(0.035, 0.07, 0.09), grey, move(side * 0.185, 0.47, 0.03), 0.008);
    kit.put(box(0.026, 0.05, 0.01), mat.light(hardware.windowLight, true), move(side * 0.185, 0.47, 0.079), 0);
  }
  return kit.build();
}
