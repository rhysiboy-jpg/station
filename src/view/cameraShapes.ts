// Camera mode's shapes (#342), built in code from the plan (cameraPlan.ts): closed hulls with the colour bands and
// badges the station has from far out, lattice, cabinets and the turning ring, and where they join. What's fixed
// or docked outside them is in cameraOutside.ts.
import * as THREE from "three";
import type { Side } from "../sim";
import { ALONG_Z, badgeFlat, badgeOn, box, chain, cylinder, Kit, materials, move, printed, type Materials } from "./cameraKit";
import { equipment, spacecraft } from "./cameraOutside";
import type { CameraPlan, EdgePart, ModulePart } from "./cameraPlan";
import { hullInset, CELL } from "./geometry";
import { hardware } from "./palette";

const { PI } = Math;

/** Round a hull, as shares of the way: between its top, its bottom and its sides. */
const QUARTERS = [0.125, 0.375, 0.625, 0.875];
const SMALL_PORTHOLE = 0.04;

/** A closed pressurised hull along z: a barrel with a wide colour band, portholes either side of it, and cone ends. */
function hull(kit: Kit, mat: Materials, m: ModulePart): void {
  const inset = hullInset(m.type) / CELL;
  const radius = m.width / 2 - inset;
  const long = m.depth - 2 * inset;
  const cap = Math.min(0.16, radius * 0.28);
  const body = long - 2 * cap;
  const big = radius > 0.6;
  // The badge sits on the band, so the band is as wide as it needs.
  const badge = big ? (body > 1.8 ? 0.8 : 0.62) : 0.44;
  const half = Math.min(0.32, (badge / 2 + (big ? 0.08 : 0.05)) / body);
  const band: [number, number] = [0.5 - half, 0.5 + half];
  let size = big ? (body > 1.8 ? 0.11 : 0.08) : 0.055;
  // Portholes in rows from the band outwards, where no port or badge is.
  const rows: number[] = [];
  const step = size * (big ? 5.2 : 4.6);
  const start = half * body + size * 2;
  for (let at = start; at < body / 2 - size * 1.7; at += step) rows.push(0.5 - at / body, 0.5 + at / body);
  // No room beside the band: they go in it, clear of its badge and side ports. Every hull has some, so it shows when it's Offline.
  if (rows.length === 0) {
    rows.push(0.5);
    size = SMALL_PORTHOLE;
  }
  const round = big ? [0.09, 0.18, 0.32, 0.41, 0.59, 0.68, 0.82, 0.91] : QUARTERS;
  const windows = rows.flatMap((v) => round.map((u): [number, number] => [u, v]));

  kit.put(cylinder(radius, radius, body), mat.skin(m, 2 * PI * radius, body, band, windows, size), ALONG_Z);
  for (const end of [-1, 1]) {
    const at = end * (body / 2 + cap / 2);
    kit.put(cylinder(end > 0 ? radius * 0.74 : radius, end > 0 ? radius : radius * 0.74, cap), mat.plain(m.colours.trim), chain(move(0, 0, -at), ALONG_Z, new THREE.Matrix4().makeRotationX(PI)));
    kit.put(new THREE.TorusGeometry(radius, 0.022, 8, 72), mat.metal(hardware.grey), move(0, 0, (end * body) / 2), 0);
  }
  for (const where of ["top", "bottom"] as const) badgeOn(kit, mat, m, radius, badge, where);
  // The Mission patch on both its shoulders, between the badge and any side port, the right way up from beside it.
  if (m.patch) for (const [middle, quarters] of [[0.73 * PI, 1], [1.27 * PI, 3]] as const) printed(kit, mat.patch(m.patch, quarters), radius + 0.002, big ? 0.58 : 0.3, middle);
}

/** The Expandable module: a soft, fat hull with straps round it, along x from its port. */
function expandable(kit: Kit, mat: Materials, m: ModulePart): void {
  const radius = 0.43;
  const barrel = 0.46;
  kit.frame.multiply(new THREE.Matrix4().makeRotationY(PI / 2));
  // Turned to lie along z like the others; its badge turns back.
  const turned: ModulePart = { ...m, turn: ((m.turn + 270) % 360) as ModulePart["turn"] };
  kit.put(cylinder(radius, radius, barrel), mat.skin(m, 2 * PI * radius, barrel, [0, 1], QUARTERS.map((u) => [u, 0.5]), SMALL_PORTHOLE), ALONG_Z);
  for (const end of [-1, 1]) {
    const dome = new THREE.SphereGeometry(radius, 48, 12, 0, 2 * PI, 0, PI / 2).scale(1, 0.48, 1);
    kit.put(dome, mat.plain(m.colours.band), chain(move(0, 0, (end * barrel) / 2), new THREE.Matrix4().makeRotationX((end * PI) / 2)));
    kit.put(new THREE.TorusGeometry(radius * 1.005, 0.02, 8, 48), mat.plain(hardware.strap), move(0, 0, (end * barrel) / 2), 0);
  }
  for (const where of ["top", "bottom"] as const) badgeOn(kit, mat, turned, radius, 0.4, where);
}

/** The Centrifuge ring: a wheel standing on its edge, turning about its port, with a hub and spokes. */
function rim(kit: Kit, mat: Materials, m: ModulePart): void {
  const tube = 0.4;
  const radius = m.width / 2 - tube - 0.06;
  // Portholes along both faces, and its colour round the outside.
  const count = 40;
  const windows = [0.25, 0.75].flatMap((v) => Array.from({ length: count }, (_, i): [number, number] => [(i + 0.5) / count, v]));
  kit.put(new THREE.TorusGeometry(radius, tube, 28, 144), mat.skin(m, 2 * PI * radius, 2 * PI * tube, null, windows, 0.07));
  kit.put(new THREE.CylinderGeometry(radius + tube + 0.012, radius + tube + 0.012, 0.42, 144, 1, true), mat.plain(m.colours.band), ALONG_Z, 0);
  for (const z of [-0.21, 0.21]) kit.put(new THREE.TorusGeometry(radius + tube, 0.02, 6, 144), mat.plain(hardware.ink), move(0, 0, z), 0);
  kit.put(cylinder(0.42, 0.42, 0.8), mat.plain(m.colours.hull), ALONG_Z);
  kit.put(cylinder(0.3, 0.3, 0.88), mat.metal(hardware.grey), ALONG_Z);
  const spoke = radius - tube - 0.3;
  for (let i = 0; i < 4; i++) {
    const round = new THREE.Matrix4().makeRotationZ((i * PI) / 2);
    kit.put(cylinder(0.15, 0.15, spoke), mat.plain(m.colours.trim), chain(round, move(0, 0.35 + spoke / 2, 0)));
    // A badge on the outside at each quarter.
    kit.put(new THREE.PlaneGeometry(0.4, 0.4), mat.badge(m.type, i % 2 ? 0 : -m.turn / 90), chain(round, move(0, radius + tube + 0.02, 0), new THREE.Matrix4().makeRotationX(-PI / 2)), 0);
  }
}

/** Open lattice along z: four long beams, square frames, and braces between them. */
function lattice(kit: Kit, mat: Materials, m: ModulePart): void {
  const r = 0.27;
  const long = m.depth;
  const bays = Math.max(2, Math.round(long * 2));
  const bay = long / bays;
  const [beam, brace] = [mat.plain(hardware.blanket), mat.metal(hardware.grey)];
  for (const x of [-r, r]) for (const y of [-r, r]) kit.put(box(0.06, 0.06, long - 0.02), beam, move(x, y, 0), 0.01);
  const slant = Math.atan2(2 * r, bay);
  // Short of the corners, which their beams cover.
  const length = Math.hypot(2 * r, bay) - 0.04;
  for (let i = 0; i <= bays; i++) {
    const z = -long / 2 + i * bay + (i === 0 ? 0.03 : i === bays ? -0.03 : 0);
    for (const s of [-r, r]) {
      kit.put(box(2 * r, 0.05, 0.05), beam, move(0, s, z), 0.006);
      kit.put(box(0.05, 2 * r, 0.05), beam, move(s, 0, z), 0.006);
    }
    if (i === bays) continue;
    const lean = i % 2 ? slant : -slant;
    for (const s of [-r, r]) {
      kit.put(box(0.034, 0.034, length), brace, chain(move(0, s, z + bay / 2), new THREE.Matrix4().makeRotationY(lean)), 0);
      kit.put(box(0.034, 0.034, length), brace, chain(move(s, 0, z + bay / 2), new THREE.Matrix4().makeRotationX(lean)), 0);
    }
  }
  kit.put(box(0.46, 0.03, 0.46), mat.metal(hardware.steel), move(0, r + 0.04, 0), 0.01);
  badgeFlat(kit, mat, m, 0.42, 0, r + 0.065, 0);
}

/** The Control centre: racks of computers on a frame, with rows of lights. */
function cabinet(kit: Kit, mat: Materials, m: ModulePart): void {
  const [w, d] = [m.width - 0.26, m.depth - 0.22];
  kit.put(box(w, 0.46, d), mat.metal(m.colours.hull), move(0, 0, 0));
  const lamp = mat.light(m.colours.light, m.lit);
  // Two racks at each end, and the badge on the plate between them.
  const rack = (d - 0.5) / 4;
  for (const end of [-1, 1])
    for (const k of [0, 1]) {
      const z = end * (0.25 + rack * (k + 0.5));
      for (const face of [-1, 1]) {
        kit.put(box(w - 0.12, 0.1, rack - 0.07), mat.plain(hardware.rackFace), move(0, face * 0.27, z), 0.01);
        for (const row of [-0.3, 0, 0.3]) kit.put(box((w - 0.12) * 0.22, 0.02, (rack - 0.07) * 0.55), lamp, move((w - 0.12) * row, face * 0.325, z), 0);
      }
      for (const side of [-1, 1]) for (const y of [-0.1, 0.02, 0.14]) kit.put(box(0.02, 0.035, rack - 0.14), lamp, move((side * w) / 2, y - 0.02, z), 0);
    }
  badgeFlat(kit, mat, m, 0.42, 0, 0.236, 0);
}

const SHAPES: Record<ModulePart["silhouette"], (kit: Kit, mat: Materials, m: ModulePart, grid: THREE.Matrix4) => void> = { hull, expandable, rim, lattice, cabinet, craft: spacecraft };

/** Faces out through an edge: a shape built along y then runs through it. */
const through = ({ x, z, side }: EdgePart): THREE.Matrix4 => {
  const round: Record<Side, number> = { north: PI, south: 0, east: PI / 2, west: -PI / 2 };
  return chain(move(x, 0, z), new THREE.Matrix4().makeRotationY(round[side]), ALONG_Z);
};

/** The station, its middle at (0, 0, 0). */
export function buildStation(plan: CameraPlan): THREE.Group {
  const kit = new Kit();
  const mat = materials();
  const home = move(-plan.centre.x, 0, -plan.centre.z);
  for (const m of plan.modules) {
    // Three.js turns anticlockwise seen from above; the grid turns clockwise.
    kit.frame = chain(home, move(m.x, 0, m.z), new THREE.Matrix4().makeRotationY((-m.turn * PI) / 180));
    SHAPES[m.silhouette](kit, mat, m, home);
  }
  for (const e of plan.equipment) {
    kit.frame = home;
    equipment(kit, mat, e);
  }
  kit.frame = home;
  for (const j of plan.joins) {
    const at = through(j);
    if (j.truss) {
      kit.put(box(0.34, 0.5, 0.34), mat.metal(hardware.steel), at);
      continue;
    }
    kit.put(cylinder(0.25, 0.25, 0.5), mat.plain(hardware.blanketShade), at);
    kit.put(cylinder(0.29, 0.29, 0.08), mat.metal(hardware.grey), at, 0.01);
  }
  for (const p of plan.ports) {
    // Bare structure's free ends need no hatch.
    if (p.truss) continue;
    const at = through(p);
    const r = p.docking ? 0.28 : 0.23;
    kit.put(cylinder(r, r, 0.3), mat.metal(hardware.grey), chain(at, move(0, -0.15, 0)));
    kit.put(cylinder(r * 0.74, r * 0.74, 0.02), mat.metal(hardware.steel), chain(at, move(0, 0.008, 0)), 0);
    if (p.docking) kit.put(new THREE.TorusGeometry(r * 0.88, 0.028, 8, 32), mat.metal(hardware.steel), chain(at, new THREE.Matrix4().makeRotationX(PI / 2)), 0);
  }
  return kit.build();
}
