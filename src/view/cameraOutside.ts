// What's outside the station's hulls in Camera mode (#343): the equipment on its hardpoints, and the spacecraft at
// its docking ports. Each is the 3D shape of its drawing in the Illustrated look (hardwareView.ts,
// spacecraftView.ts), built from the same sizes.
//
// Each is built standing where it's fixed: y runs out from the station, z up away from Earth, x along the edge.
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { outward } from "../sim";
import { box, chain, cylinder, move, type Kit, type Materials } from "./cameraKit";
import type { EdgePart, EquipmentPart, ModulePart } from "./cameraPlan";
import { CELL, MODULE_INSET } from "./geometry";
import { blend, hardware } from "./palette";
import { NAME_AT, type SpacecraftKind } from "./spacecraftLook";

const { PI } = Math;
/** The 2D look's pixels, in cells. */
const px = (n: number): number => n / CELL;
const about = (axis: "x" | "y" | "z", angle: number): THREE.Matrix4 => {
  const m = new THREE.Matrix4();
  return axis === "x" ? m.makeRotationX(angle) : axis === "y" ? m.makeRotationY(angle) : m.makeRotationZ(angle);
};

/** Stands at an edge, on the outline drawn there in the 2D look, facing out through it. */
function standing({ x, z, side }: EdgePart, sunk: number): THREE.Matrix4 {
  const [ox, oz] = outward(side);
  const out = new THREE.Vector3(ox, 0, oz);
  const up = new THREE.Vector3(0, 1, 0);
  return chain(move(x - ox * sunk, 0, z - oz * sunk), new THREE.Matrix4().makeBasis(out.clone().cross(up), out, up));
}

/** A round shape about y from [radius, along] points, going outwards, with crisp edges where it bends. */
function turned(points: [number, number][], from = 0, arc = 2 * PI, smooth = false): THREE.LatheGeometry {
  const at = points.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y));
  // A point given twice keeps the faces either side of it from being shaded as one curve.
  return new THREE.LatheGeometry(smooth ? at : at.flatMap((p, i) => (i === 0 || i === at.length - 1 ? [p] : [p, p.clone()])), Math.max(6, Math.round((arc / (2 * PI)) * 64)), from, arc);
}
/** The same from a 2D outline's [along, half its width], in the look's pixels, shut at both ends. */
const round = (sides: [number, number][], smooth = false): THREE.LatheGeometry => {
  const body = sides.map(([along, half]): [number, number] => [px(half), px(along)]);
  return smooth ? turned(body, 0, 2 * PI, true) : turned([[0, body[0]![1]], ...body, [0, body.at(-1)![1]]]);
};

/** How wide an outline is at this point along it. */
function halfAt(sides: [number, number][], along: number): number {
  const i = Math.max(1, sides.findIndex(([a]) => a >= along));
  const [[a, r], [b, s]] = [sides[i - 1]!, sides[i]!];
  return b === a ? s : r + ((s - r) * (along - a)) / (b - a);
}
/** A patch of a round body's surface, a hair above it: from one point along to another, and `arc` radians wide about `middle` (0 is the top). */
function strip(sides: [number, number][], from: number, to: number, middle: number, arc: number, proud = 0.004): THREE.LatheGeometry {
  const stops = [from, ...sides.map(([a]) => a).filter((a) => a > from && a < to), to];
  return turned(stops.map((a): [number, number] => [px(halfAt(sides, a)) + proud, px(a)]), middle - arc / 2, arc, true);
}

/** A flat plate cut to a shape in x and y, this thick. */
function plate(points: [number, number][], thick: number): THREE.BufferGeometry {
  const flat = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth: thick, bevelEnabled: false });
  const shape = mergeVertices(flat.translate(0, 0, -thick / 2));
  flat.dispose();
  return shape;
}

/** Where a piece a cell long starts and ends, out from the outline, as hardwareView.ts has them. */
const NEAR = px(9);
const FAR = px(51);
const LONG = FAR - NEAR;
const MIDDLE = (NEAR + FAR) / 2;

/** The bracket and mast a piece is held by. It starts well inside the edge, to reach a round hull or a slim lattice. */
function mount(kit: Kit, mat: Materials, length: number): void {
  kit.put(cylinder(px(2.6), px(2.6), length + 0.2, 16), mat.metal(hardware.grey), move(0, (length - 0.2) / 2, 0), 0.01);
  kit.put(box(px(15), px(4.5) + 0.12, px(15)), mat.metal(hardware.steel), move(0, px(4.5) / 2 - 0.06, 0), 0.012);
}

function solarPanel(kit: Kit, mat: Materials, e: EquipmentPart): void {
  mount(kit, mat, NEAR);
  const [frame, back] = [mat.metal(e.look.trim), mat.plain(hardware.blanketShade)];
  // It turns about its mast, leaning to the sun's side.
  const lean = about("y", e.at.side === "north" || e.at.side === "east" ? e.lean : -e.lean);
  const place = (...at: THREE.Matrix4[]) => chain(lean, ...at);
  // As many cells long as it takes up (#352).
  const end = FAR + e.length - 1;
  const long = end - NEAR;
  const middle = (NEAR + end) / 2;
  if (e.look.style === "roll-out") {
    // Two blankets unrolled from a drum at the mast, a boom between them.
    for (const side of [-1, 1]) {
      const at = side * px(12.3);
      kit.put(box(px(18), long, 0.014), back, place(move(at, middle, -0.004)), 0.01);
      kit.put(new THREE.PlaneGeometry(px(17.4), long - 0.02), mat.cells(3, 8 * e.length), place(move(at, middle, 0.006)), 0);
    }
    kit.put(cylinder(px(1.6), px(1.6), long, 12), frame, place(move(0, middle, 0)), 0.008);
    for (const [y, r] of [[NEAR, 3], [end, 1.8]] as const) kit.put(cylinder(px(r), px(r), px(45), 20), frame, place(move(0, y, 0), about("z", PI / 2)), 0.01);
    return;
  }
  // Four rows of two to a cell of the grid, in a pale frame.
  const rows = 4 * e.length;
  kit.put(box(px(44), long, 0.045), frame, place(move(0, middle, 0)), 0.012);
  const deep = (long - px(2.4)) / rows;
  for (let i = 0; i < rows; i++)
    for (const side of [-1, 1]) {
      const [w, h] = [px(19.4), deep - px(1.6)];
      const at = place(move(side * px(10.7), NEAR + px(1.2) + deep * (i + 0.5), 0));
      kit.put(new THREE.PlaneGeometry(w, h), mat.cells(4, 2), chain(at, move(0, 0, 0.0235)), 0);
      kit.put(new THREE.PlaneGeometry(w, h), back, chain(at, move(0, 0, -0.0235), about("y", PI)), 0);
    }
}

function radiator(kit: Kit, mat: Materials, e: EquipmentPart): void {
  mount(kit, mat, NEAR);
  const face = mat.warm(e.look.body, e.glow);
  if (e.look.style === "roll-out") {
    // Folded out like a screen: leaves that zigzag up and down, on a scissor frame each side.
    const leaves = 5;
    const leaf = LONG / leaves;
    const steep = 0.52;
    const slope = leaf / Math.cos(steep);
    for (let i = 0; i < leaves; i++) {
      const at = chain(move(0, NEAR + leaf * (i + 0.5), 0), about("x", i % 2 ? -steep : steep));
      kit.put(box(px(36), slope - 0.008, 0.024), face, at, 0.012);
      for (const s of [-1, 1]) kit.put(box(0.022, slope * 1.05, 0.03), mat.metal(e.look.trim), chain(at, move(s * px(18.6), 0, 0)), 0);
    }
    return;
  }
  // A flat panel, its coolant pipe running up and down both faces.
  kit.put(box(px(36), LONG, 0.05), face, move(0, MIDDLE, 0), 0.012);
  const [from, to] = [NEAR + px(5), FAR - px(5)];
  const runs = [-13, -6.5, 0, 6.5, 13].map(px);
  const pipe = mat.metal(e.look.trim);
  for (const z of [-0.028, 0.028]) {
    runs.forEach((x, i) => {
      kit.put(cylinder(0.017, 0.017, to - from, 8), pipe, move(x, (from + to) / 2, z), 0);
      const next = runs[i + 1];
      if (next !== undefined) kit.put(cylinder(0.017, 0.017, next - x + 0.034, 8), pipe, chain(move((x + next) / 2, i % 2 ? from : to, z), about("z", PI / 2)), 0);
    });
  }
}

/** Two rows of bolted tiles over each other above the middle and two below, making a blunt prow in front of the hull. */
function shield(kit: Kit, mat: Materials, e: EquipmentPart): void {
  for (const x of [-0.31, 0.31]) for (const z of [-0.2, 0.2]) kit.put(cylinder(0.03, 0.03, 0.42, 10), mat.metal(e.look.trim), move(x, 0.06, z), 0);
  const tones = [mat.plain(e.look.body), mat.plain(blend(e.look.body, hardware.blanket, 0.35))];
  const steep = 0.62;
  for (const half of [-1, 1])
    for (const [row, breaks] of [[0, [-23, -8, 8, 23]], [1, [-23, -15, 0, 15, 23]]] as const)
      for (let i = 0; i + 1 < breaks.length; i++) {
        const [a, b] = [px(breaks[i]!), px(breaks[i + 1]!)];
        // The outer row stands a little proud of the one behind it.
        const at = chain(move((a + b) / 2, row ? 0.43 : 0.29, half * (row ? 0.13 : 0.33)), about("x", half * steep));
        kit.put(box(b - a - 0.012, 0.05, 0.29), tones[i % 2]!, at, 0.01);
        for (const x of [-1, 1]) kit.put(cylinder(0.018, 0.018, 0.02, 8), mat.metal(e.look.trim), chain(at, move(x * ((b - a) / 2 - 0.055), 0.03, 0)), 0);
      }
}

/** A dish, `r` across its half, looking up from a mast and leaning `lean` out: its feed is held over the middle on three struts. */
function dish(kit: Kit, mat: Materials, e: EquipmentPart, y: number, z: number, r: number, lean: number): void {
  const at = chain(move(0, y, z), about("x", PI / 2 - lean));
  const deep = r * 0.34;
  const curve = (t: number): [number, number] => [r * t, deep * t * t];
  const steps = Array.from({ length: 13 }, (_, i) => i / 12);
  kit.put(turned(steps.map((t) => curve(t)).map(([a, b]): [number, number] => [a, b - 0.025]), 0, 2 * PI, true), mat.plain(hardware.blanketShade), at, 0.014);
  // Its hollow faces the other way.
  kit.put(turned(steps.map((t) => curve(1 - t)), 0, 2 * PI, true), mat.plain(e.look.body), at, 0);
  kit.put(new THREE.TorusGeometry(r, 0.016, 8, 64), mat.metal(e.look.trim), chain(at, move(0, deep, 0), about("x", PI / 2)), 0);
  const focus = r * 0.95;
  const strut = mat.metal(e.look.trim);
  const reach = Math.hypot(r * 0.86, focus - deep * 0.74);
  for (let i = 0; i < 3; i++) kit.put(cylinder(0.011, 0.011, reach, 6), strut, chain(at, about("y", (i * 2 * PI) / 3 + 0.5), move(0, (focus + deep * 0.74) / 2, r * 0.43), about("x", -Math.atan2(r * 0.86, focus - deep * 0.74))), 0);
  kit.put(cylinder(r * 0.13, r * 0.2, r * 0.2, 20), strut, chain(at, move(0, focus, 0)), 0.01);
  kit.put(cylinder(r * 0.2, r * 0.28, r * 0.2, 20), strut, chain(at, move(0, -0.03, 0)), 0.01);
}

function antenna(kit: Kit, mat: Materials, e: EquipmentPart): void {
  if (e.look.style === "array") {
    // A flat tile of small antennas, square to its mast.
    mount(kit, mat, px(13));
    kit.put(box(px(36), px(32), 0.09), mat.plain(e.look.body), move(0, px(28), 0), 0.012);
    for (const y of [17, 24, 31, 38]) for (const x of [-12, -4, 4, 12]) kit.put(cylinder(px(1.4), px(2.6), 0.14, 12), mat.metal(e.look.trim), chain(move(px(x), px(y + 0.5), 0), about("x", PI / 2)), 0.006);
    return;
  }
  const wide = e.look.style === "wide";
  const [y, r, z] = wide ? [px(29), px(21.5), 0.12] : [px(28), px(15.5), 0.04];
  mount(kit, mat, y);
  kit.put(cylinder(px(2.6), px(3.4), z + 0.12, 16), mat.metal(hardware.grey), chain(move(0, y, z / 2 - 0.05), about("x", PI / 2)), 0.01);
  dish(kit, mat, e, y, z + 0.03, r, wide ? 0.3 : 0.42);
}

/** The Deep-space dish's receiver, on its second hardpoint. */
function receiver(kit: Kit, mat: Materials): void {
  mount(kit, mat, NEAR);
  kit.put(box(px(30), px(26), px(22)), mat.plain(hardware.grey), move(0, NEAR + px(13), 0), 0.012);
  for (const y of [16, 22, 28]) for (const z of [-1, 1]) kit.put(box(px(22), px(1.8), 0.02), mat.metal(hardware.steel), move(0, px(y), z * px(11.4)), 0);
}

/** A piece of equipment where it's fixed. The kit's frame is the grid's. */
export function equipment(kit: Kit, mat: Materials, e: EquipmentPart): void {
  const grid = kit.frame;
  const sunk = px(MODULE_INSET);
  if (e.partner) {
    kit.frame = chain(grid, standing(e.partner, sunk));
    receiver(kit, mat);
    // Its cable, back along the hull.
    const [dx, dz] = [e.at.x - e.partner.x, e.at.z - e.partner.z];
    kit.frame = chain(grid, move((e.at.x + e.partner.x) / 2, 0, (e.at.z + e.partner.z) / 2));
    const [ox, oz] = outward(e.at.side);
    kit.put(box(Math.max(0.05, Math.abs(dx)), 0.05, Math.max(0.05, Math.abs(dz))), mat.metal(hardware.steel), move(-ox * 0.09, 0, -oz * 0.09), 0);
  }
  kit.frame = chain(grid, standing(e.at, sunk));
  ({ panel: solarPanel, fins: radiator, plate: shield, dish: antenna, rack: () => {} })[e.look.shape](kit, mat, e);
}

/** The collar that docks. */
const collar = (kit: Kit, mat: Materials): void => kit.put(round([[-3, 9], [5, 9]]), mat.metal(hardware.steel), undefined, 0.012);
/** An engine's bell, its narrow end at `from`. */
const bell = (kit: Kit, mat: Materials, from: number, to: number, narrow: number, wide: number, x = 0): void =>
  kit.put(turned([[px(narrow), px(from)], [px(wide), px(to)], [px(wide) * 0.8, px(to) - 0.01], [0, px(from) + 0.01]]), mat.metal(hardware.grey), move(px(x), 0, 0), 0.01);

/** Its body's outline, for what's printed or set on it. */
const BODY: Record<Exclude<SpacecraftKind, "payload" | "large-payload">, [number, number][]> = {
  crew: [[5, 10], [12, 11.5], [44, 20], [47, 20]],
  cargo: [[5, 9], [13, 13], [70, 13]],
  liner: [[5, 9], [14, 12.5], [26, 15.5], [42, 17.5], [92, 17.5], [112, 14.5], [126, 11]],
};

/** A blunt cone on a trunk wrapped in solar cells. */
function crew(kit: Kit, mat: Materials): void {
  kit.put(round(BODY.crew), mat.plain(hardware.blanket));
  kit.put(round([[46, 20.4], [50, 20.4]]), mat.metal(hardware.steel), undefined, 0.01);
  const trunk: [number, number][] = [[49, 18], [84, 18]];
  kit.put(round(trunk), mat.plain(hardware.blanket));
  for (const side of [-1, 1]) {
    kit.put(strip(trunk, 53, 81, (side * PI) / 2, 1.5), mat.cells(10, 7), undefined, 0);
    kit.put(strip(BODY.crew, 13, 19, side * 0.55, 0.5), mat.light(hardware.glass, false), undefined, 0);
    // Thruster pods by the shield.
    for (const up of [-1, 1]) kit.put(box(px(6), px(7), px(4)), mat.metal(hardware.steel), chain(about("y", side * (PI / 2 + up * 0.35)), move(0, px(39), px(18)), about("x", 0.26)), 0.008);
  }
}

/** A cylinder, its solar wings folded along its flanks. */
function cargo(kit: Kit, mat: Materials): void {
  kit.put(round(BODY.cargo), mat.plain(hardware.blanket));
  for (const at of [16, 66]) kit.put(new THREE.TorusGeometry(px(13), 0.012, 8, 64), mat.metal(hardware.grey), chain(move(0, px(at), 0), about("x", PI / 2)), 0);
  for (const side of [-1, 1]) {
    for (const at of [24, 58]) kit.put(box(px(8), px(3), px(4)), mat.metal(hardware.steel), move(side * px(14), px(at + 1.5), 0), 0);
    const wing = chain(move(side * px(17.5), px(43), 0), about("y", side * -0.3));
    kit.put(box(0.03, px(46), px(30)), mat.metal(hardware.grey), wing, 0.012);
    for (const face of [-1, 1]) kit.put(new THREE.PlaneGeometry(px(28), px(44)), mat.cells(5, 8), chain(wing, move(face * 0.017, 0, 0), about("y", (face * PI) / 2)), 0);
  }
  kit.put(round([[70, 11], [78, 11]]), mat.metal(hardware.steel));
  bell(kit, mat, 78, 84, 4, 7);
}

/** Long and smooth, with fins, and a dark band down each side with a window for every seat. */
function liner(kit: Kit, mat: Materials, lit: boolean): void {
  kit.put(round(BODY.liner, true), mat.plain(hardware.radiatorPanel));
  kit.put(round([[125.6, 11], [126.4, 11]]), mat.metal(hardware.steel), undefined, 0);
  for (const side of [-1, 1]) {
    kit.put(strip(BODY.liner, 28, 100, side * 0.95, 0.36), mat.plain(hardware.steel), undefined, 0);
    for (let x = 34; x < 98; x += 16) kit.put(strip(BODY.liner, x, x + 9, side * 0.95, 0.2, 0.008), mat.light(hardware.windowLight, lit), undefined, 0);
    kit.put(strip(BODY.liner, 14, 20, side * 0.42, 0.55), mat.light(hardware.glass, false), undefined, 0);
    kit.put(plate([[side * 13, 98], [side * 19.5, 126], [side * 19.5, 130], [side * 10, 124]].map(([x, y]): [number, number] => [px(x!), px(y!)]), 0.045), mat.metal(hardware.steel), undefined, 0.01);
    bell(kit, mat, 126, 132, 2.5, 4, side * 5);
  }
}

/** A sponsor's experiment strapped into its crate, on the carrier that flew it here. */
function crate(kit: Kit, mat: Materials, to: number, half: number): void {
  const [mid, long] = [px((5 + to) / 2), px(to - 5)];
  kit.put(box(px(half * 2), long, px(half * 2)), mat.metal(hardware.steel), move(0, mid, 0));
  // Pale panels on its four long faces, and straps over them.
  for (let i = 0; i < 4; i++) {
    const face = about("y", (i * PI) / 2);
    kit.put(box(px(half * 2 - 8), px(to - 13), 0.03), mat.plain(hardware.blanket), chain(face, move(0, mid, px(half))), 0.008);
    for (const at of [15, to - 10]) kit.put(box(px(half * 2) + 0.05, 0.05, 0.02), mat.metal(hardware.grey), chain(face, move(0, px(at), px(half) + 0.02)), 0);
  }
  const from = to + 5;
  kit.put(round([[to, 9], [from, 9]]), mat.metal(hardware.steel), undefined, 0.01);
  const bus: [number, number][] = [[from, 15], [from + 22, 15]];
  kit.put(round(bus), mat.metal(hardware.grey));
  for (let i = 0; i < 4; i++) kit.put(strip(bus, from + 2, from + 20, PI / 4 + (i * PI) / 2, 1.1), mat.cells(6, 5), undefined, 0);
  for (const x of [-6, 6]) bell(kit, mat, from + 22, from + 30, 2, 4, x);
}

const CRAFTS: Record<SpacecraftKind, (kit: Kit, mat: Materials, lit: boolean) => void> = {
  crew,
  cargo,
  liner,
  payload: (kit, mat) => crate(kit, mat, 45, 16),
  "large-payload": (kit, mat) => crate(kit, mat, 49, 19),
};

/** How many quarters to turn something on a spacecraft, so that it reads as on the game's screen. */
const QUARTERS = { north: 0, east: 3, south: 2, west: 1 };

/** A spacecraft at its docking port, lying out from it. `grid` is the station's own frame, not the module's. */
export function spacecraft(kit: Kit, mat: Materials, m: ModulePart, grid: THREE.Matrix4): void {
  const { kind, from } = m.craft!;
  // Its docking end stands off the port's edge, which it faces.
  kit.frame = chain(grid, standing(from, -px(MODULE_INSET)));
  collar(kit, mat);
  CRAFTS[kind](kit, mat, m.lit);
  const quarters = QUARTERS[from.side];
  // Above and below, so it can be told from either side.
  const at = NAME_AT[kind];
  const size = 24;
  const body = kind === "payload" || kind === "large-payload" ? undefined : BODY[kind];
  for (const under of [0, PI]) {
    if (body) kit.put(strip(kind === "crew" ? [[49, 18], [84, 18]] : body, at - size / 2, at + size / 2, under, size / (kind === "crew" ? 18 : halfAt(body, at)), 0.012), mat.badge(m.type, quarters), undefined, 0);
    else kit.put(new THREE.PlaneGeometry(px(size), px(size)), mat.badge(m.type, quarters), chain(about("y", under), move(0, px(at), px(kind === "payload" ? 16 : 19) + 0.032)), 0);
    if (m.patch && body) kit.put(strip(body, 21, 43, under, 1.35, 0.008), mat.patch(m.patch, quarters), undefined, 0);
  }
}
