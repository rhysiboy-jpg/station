// Camera mode's shapes (#342), built in code from the plan (cameraPlan.ts): closed hulls with the colour bands and
// badges the station has from far out, lattice, cabinets and the turning ring. Everything of one material is
// joined into one mesh, so that a station of a hundred modules takes a few draws and not thousands.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ModuleTypeId, Side } from "../sim";
import { BADGES } from "./badges";
import type { CameraPlan, EdgePart, ModulePart } from "./cameraPlan";
import { hullInset, CELL } from "./geometry";
import { hardware } from "./palette";

const css = (hex: number): string => `#${hex.toString(16).padStart(6, "0")}`;
const { PI } = Math;
/** How thick the dark outline round everything is. */
const INK = 0.018;
/** Pixels a unit in the hulls' pictures, and the most across one: the ring's is very long. */
const SKIN = 340;
const SKIN_MOST = 4096;
/** How much light a lit window gives by day. */
const GLOW = 0.55;

/** Rotations that lay a shape built along y: along the module's depth, or across its width. */
const ALONG_Z = new THREE.Matrix4().makeRotationX(PI / 2);
const ALONG_X = new THREE.Matrix4().makeRotationZ(PI / 2);
const move = (x: number, y: number, z: number): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(x, y, z);
/** Does the last first, as matrices do: `chain(a, b)` is b and then a. */
const chain = (...all: THREE.Matrix4[]): THREE.Matrix4 => all.reduce((m, n) => m.clone().multiply(n));

/** Gathers shapes by material, each put in place, then joins them. */
class Kit {
  private readonly parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private readonly ink: THREE.BufferGeometry[] = [];
  /** Where the module being built is, and how it's turned. */
  frame = new THREE.Matrix4();

  /** Adds a shape. `outline` 0 leaves its dark line off. */
  put(shape: THREE.BufferGeometry, material: THREE.Material, at: THREE.Matrix4 = new THREE.Matrix4(), outline = INK): void {
    const place = this.frame.clone().multiply(at);
    if (outline > 0) {
      // The outline is the same shape a little bigger, seen from the inside.
      shape.computeBoundingBox();
      const size = shape.boundingBox!.getSize(new THREE.Vector3());
      const middle = shape.boundingBox!.getCenter(new THREE.Vector3());
      const grow = (d: number) => 1 + (2 * outline) / Math.max(d, 0.001);
      const line = shape.clone();
      line.translate(-middle.x, -middle.y, -middle.z).scale(grow(size.x), grow(size.y), grow(size.z)).translate(middle.x, middle.y, middle.z);
      this.ink.push(line.applyMatrix4(place));
    }
    const list = this.parts.get(material) ?? [];
    list.push(shape.applyMatrix4(place));
    this.parts.set(material, list);
  }

  build(): THREE.Group {
    const group = new THREE.Group();
    const add = (shapes: THREE.BufferGeometry[], material: THREE.Material): THREE.Mesh | undefined => {
      if (shapes.length === 0) return undefined;
      const mesh = new THREE.Mesh(mergeGeometries(shapes), material);
      for (const s of shapes) s.dispose();
      group.add(mesh);
      return mesh;
    };
    for (const [material, shapes] of this.parts) {
      const mesh = add(shapes, material)!;
      // Badges are printed on the hull, not another surface.
      mesh.castShadow = !material.transparent;
      mesh.receiveShadow = true;
    }
    const outlines = add(this.ink, new THREE.MeshBasicMaterial({ color: hardware.ink, side: THREE.BackSide }));
    if (outlines) outlines.name = "outlines";
    return group;
  }
}

const solid = (color: number, roughness = 0.62, metalness = 0.05): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness, metalness });

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext("2d")!];
}
function picture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The materials one station needs, made as they're asked for. */
function materials() {
  const made = new Map<string, THREE.Material>();
  const once = <M extends THREE.Material>(key: string, make: () => M): M => {
    if (!made.has(key)) made.set(key, make());
    return made.get(key) as M;
  };
  return {
    plain: (color: number) => once(`plain:${color}`, () => solid(color)),
    metal: (color: number) => once(`metal:${color}`, () => solid(color, 0.45, 0.35)),
    light: (color: number, lit: boolean) =>
      once(`light:${color}:${lit}`, () => new THREE.MeshStandardMaterial({ color: lit ? color : hardware.glass, emissive: lit ? color : 0x000000, emissiveIntensity: GLOW, roughness: 0.3 })),
    /** A hull's cloth, `around` by `along` units, with its band and windows: `windows` as shares of each. */
    skin: (m: ModulePart, around: number, along: number, band: [number, number] | null, windows: [number, number][], size: number) =>
      once(`skin:${m.type}:${m.lit}`, () => {
        const dense = Math.min(SKIN, SKIN_MOST / Math.max(around, along));
        const [w, h] = [around * dense, along * dense];
        const [c, g] = canvas(w, h);
        const [e, glow] = canvas(w, h);
        g.fillStyle = css(m.colours.hull);
        g.fillRect(0, 0, c.width, c.height);
        glow.fillStyle = "#000";
        glow.fillRect(0, 0, e.width, e.height);
        // Panels of blanket, some a little darker, and their seams.
        const [nx, ny] = [Math.max(8, Math.round(around / 0.42)), Math.max(2, Math.round(along / 0.42))];
        const [pw, ph] = [w / nx, h / ny];
        for (let i = 0; i < nx; i++)
          for (let j = 0; j < ny; j++) {
            g.globalAlpha = 0.05 + ((i * 13 + j * 7) % 5) * 0.03;
            g.fillStyle = (i * 7 + j * 3) % 3 ? "#fff" : css(m.colours.trim);
            g.fillRect(i * pw, j * ph, pw, ph);
          }
        g.globalAlpha = 0.6;
        g.strokeStyle = css(m.colours.trim);
        g.lineWidth = dense * 0.012;
        g.beginPath();
        for (let i = 0; i < nx; i++) g.rect(i * pw, 0, 0, h);
        for (let j = 1; j < ny; j++) g.rect(0, j * ph, w, 0);
        g.stroke();
        g.globalAlpha = 1;
        if (band) {
          const [from, to] = band.map((b) => b * h) as [number, number];
          g.fillStyle = css(m.colours.band);
          g.fillRect(0, from, w, to - from);
          g.fillStyle = css(hardware.ink);
          for (const y of [from, to]) g.fillRect(0, y - dense * 0.01, w, dense * 0.02);
        }
        for (const [u, v] of windows) {
          const [x, y, r] = [u * w, v * h, size * dense];
          const ring = (radius: number, fill: string, on = g) => {
            on.fillStyle = fill;
            on.beginPath();
            on.arc(x, y, radius, 0, 2 * PI);
            on.fill();
          };
          ring(r * 1.55, css(hardware.ink));
          ring(r * 1.4, css(hardware.grey));
          ring(r * 1.08, css(hardware.ink));
          ring(r, css(m.lit ? m.colours.light : hardware.glass));
          if (m.lit) ring(r, css(m.colours.light), glow);
        }
        return new THREE.MeshStandardMaterial({ map: picture(c), emissiveMap: picture(e), emissive: 0xffffff, emissiveIntensity: GLOW, roughness: 0.7 });
      }),
    /** A module's badge, turned this many quarters clockwise. */
    badge: (type: ModuleTypeId, quarters: number) =>
      once(`badge:${type}:${quarters}`, () => {
        const [c, g] = canvas(256, 256);
        g.translate(128, 128);
        g.rotate((quarters * PI) / 2);
        g.scale(256 / 29, 256 / 29);
        g.beginPath();
        g.roundRect(-13.5, -13.5, 27, 27, 4);
        g.fillStyle = css(hardware.badge);
        g.fill();
        g.lineWidth = 1.2;
        g.strokeStyle = css(hardware.ink);
        g.stroke();
        g.lineCap = g.lineJoin = "round";
        for (const { d, line, light } of BADGES[type]) {
          g.strokeStyle = g.fillStyle = css(light ? hardware.badge : hardware.ink);
          if (line) {
            g.lineWidth = line;
            g.stroke(new Path2D(d));
          } else g.fill(new Path2D(d));
        }
        return new THREE.MeshStandardMaterial({ map: picture(c), roughness: 0.6, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      }),
  };
}
type Materials = ReturnType<typeof materials>;

const cylinder = (top: number, bottom: number, long: number, sides = 72): THREE.CylinderGeometry => new THREE.CylinderGeometry(top, bottom, long, sides);
const box = (x: number, y: number, z: number): THREE.BoxGeometry => new THREE.BoxGeometry(x, y, z);

/** A badge printed on a hull running along z, at this angle round it from the top, clockwise seen from its south end. */
function badgeOn(kit: Kit, mat: Materials, m: ModulePart, radius: number, size: number, where: "top" | "bottom" | "east" | "west"): void {
  const arc = size / radius;
  // Round from underneath: where cylinders start once they're laid along z.
  const middle = { bottom: 0, east: PI / 2, top: PI, west: (3 * PI) / 2 }[where];
  // From above and below it reads as on the game's screen, however the module is turned; on the sides, away from Earth is up.
  const turned = m.turn / 90;
  const quarters = { top: 2 - turned, bottom: turned, east: 1, west: 3 }[where];
  const shape = new THREE.CylinderGeometry(radius + 0.006, radius + 0.006, size, 12, 1, true, middle - arc / 2, arc);
  kit.put(shape, mat.badge(m.type, ((quarters % 4) + 4) % 4), ALONG_Z, 0);
}

/** A flat badge, face up, reading as on the game's screen. */
function badgeFlat(kit: Kit, mat: Materials, m: ModulePart, size: number, x: number, y: number, z: number): void {
  kit.put(new THREE.PlaneGeometry(size, size), mat.badge(m.type, (4 - m.turn / 90) % 4), chain(move(x, y, z), new THREE.Matrix4().makeRotationX(-PI / 2)), 0);
}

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
    kit.put(new THREE.PlaneGeometry(0.4, 0.4), mat.badge(m.type, i % 2 ? 0 : (4 - m.turn / 90) % 4), chain(round, move(0, radius + tube + 0.02, 0), new THREE.Matrix4().makeRotationX(-PI / 2)), 0);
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
  const length = Math.hypot(2 * r, bay);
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

/** A spacecraft, plainly, until each has its own shape (#343): a cone from its docking port and a barrel behind. */
function craft(kit: Kit, mat: Materials, m: ModulePart): void {
  const nose = 0.62;
  const port = m.width / 2 - 0.08;
  const barrel = m.width - nose - 0.2;
  kit.put(cylinder(0.42, 0.22, nose), mat.plain(m.colours.hull), chain(move(port - nose / 2, 0, 0), ALONG_X));
  kit.put(cylinder(0.42, 0.42, barrel), mat.plain(hardware.radiatorPanel), chain(move(port - nose - barrel / 2, 0, 0), ALONG_X));
  kit.put(cylinder(0.43, 0.43, 0.06), mat.metal(hardware.steel), chain(move(port - nose, 0, 0), ALONG_X), 0.01);
  kit.put(cylinder(0.3, 0.2, 0.1), mat.metal(hardware.steel), chain(move(port - nose - barrel - 0.05, 0, 0), ALONG_X), 0.01);
  kit.frame.multiply(chain(move(port - nose - barrel / 2, 0, 0), new THREE.Matrix4().makeRotationY(PI / 2)));
  badgeOn(kit, mat, { ...m, turn: ((m.turn + 270) % 360) as ModulePart["turn"] }, 0.42, 0.4, "top");
}

const SHAPES: Record<ModulePart["silhouette"], (kit: Kit, mat: Materials, m: ModulePart) => void> = { hull, expandable, rim, lattice, cabinet, craft };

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
    SHAPES[m.silhouette](kit, mat, m);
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
