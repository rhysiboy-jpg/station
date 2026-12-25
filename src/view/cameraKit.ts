// What Camera mode's shapes are made with (#342): a kit that puts shapes in place and joins everything of one
// material into one mesh, so that a station of a hundred modules takes a few draws and not thousands; the
// materials, drawn in code; and badges and patches printed on hulls.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MissionPatch, ModuleTypeId } from "../sim";
import { BADGES } from "./badges";
import type { ModulePart } from "./cameraPlan";
import { hardware } from "./palette";
import { patchParts } from "./patchArt";

const css = (hex: number): string => `#${hex.toString(16).padStart(6, "0")}`;
const { PI } = Math;
/** How thick the dark outline round everything is. */
const INK = 0.018;
/** Pixels a unit in the hulls' pictures, and the most across one: the ring's is very long. */
const SKIN = 340;
const SKIN_MOST = 4096;
/** How brightly something glows by day and by night: cameraView.ts sets it as the sun moves. */
export interface Glow {
  day: number;
  night: number;
}
const DAY_GLOW = 0.55;
const WINDOW: Glow = { day: DAY_GLOW, night: 1.5 };

/** Lays a shape built along y along the module's depth. */
export const ALONG_Z = new THREE.Matrix4().makeRotationX(PI / 2);
export const move = (x: number, y: number, z: number): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(x, y, z);
/** Does the last first, as matrices do: `chain(a, b)` is b and then a. */
export const chain = (...all: THREE.Matrix4[]): THREE.Matrix4 => all.reduce((m, n) => m.clone().multiply(n));

/** Gathers shapes by material, each put in place, then joins them. */
export class Kit {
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

const upright = (quarters: number): number => ((quarters % 4) + 4) % 4;

/** Something flat stuck on a hull, drawn round (0, 0) and turned this many quarters clockwise. */
function sticker(size: number, quarters: number, draw: (g: CanvasRenderingContext2D) => void): THREE.MeshStandardMaterial {
  const [c, g] = canvas(size, size);
  g.translate(size / 2, size / 2);
  g.rotate((upright(quarters) * PI) / 2);
  draw(g);
  return new THREE.MeshStandardMaterial({ map: picture(c), roughness: 0.6, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

/** The materials one station needs, made as they're asked for. */
export function materials() {
  const made = new Map<string, THREE.Material>();
  const once = <M extends THREE.Material>(key: string, make: () => M): M => {
    if (!made.has(key)) made.set(key, make());
    return made.get(key) as M;
  };
  return {
    plain: (color: number) => once(`plain:${color}`, () => solid(color)),
    metal: (color: number) => once(`metal:${color}`, () => solid(color, 0.45, 0.35)),
    /** A helmet's gold visor, shiny enough to catch the sun. */
    visor: () => once("visor", () => solid(hardware.visor, 0.16, 0.55)),
    light: (color: number, lit: boolean) =>
      once(`light:${color}:${lit}`, () => new THREE.MeshStandardMaterial({ color: lit ? color : hardware.glass, emissive: lit ? color : 0x000000, emissiveIntensity: DAY_GLOW, roughness: 0.3, userData: lit ? { glow: WINDOW } : {} })),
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
        return new THREE.MeshStandardMaterial({ map: picture(c), emissiveMap: picture(e), emissive: 0xffffff, emissiveIntensity: DAY_GLOW, roughness: 0.7, userData: m.lit ? { glow: WINDOW } : {} });
      }),
    /** Solar cells, `across` by `along` of them, in fine silver lines. */
    cells: (across: number, along: number) =>
      once(`cells:${across}:${along}`, () => {
        const [c, g] = canvas(across * 48, along * 48);
        g.fillStyle = css(hardware.solarCell);
        g.fillRect(0, 0, c.width, c.height);
        g.strokeStyle = css(hardware.grey);
        for (let i = 0; i <= across; i++) for (let j = 0; j <= along; j++) {
          // Each cell is two halves, with a bar between.
          g.lineWidth = 3;
          g.strokeRect(i * 48, j * 48, 48, 48);
          g.lineWidth = 0.8;
          g.strokeRect(i * 48, j * 48 + 24, 48, 0);
        }
        return new THREE.MeshStandardMaterial({ map: picture(c), roughness: 0.32, metalness: 0.35 });
      }),
    /** A radiator's white face, glowing with the heat it dumps, 0 to 1. */
    warm: (color: number, glow: number) => {
      const step = Math.round(glow * 8) / 8;
      return once(`warm:${color}:${step}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.5, emissive: hardware.radiatorGlow, emissiveIntensity: step * 0.5, userData: { glow: { day: step * 0.5, night: step * 0.12 } satisfies Glow } }));
    },
    /** A module's badge, turned this many quarters clockwise. */
    badge: (type: ModuleTypeId, quarters: number) =>
      once(`badge:${type}:${upright(quarters)}`, () =>
        sticker(256, quarters, (g) => {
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
        }),
      ),
    /** The Mission patch, turned this many quarters clockwise. There's only one mission. */
    patch: (patch: MissionPatch, quarters: number) =>
      once(`patch:${upright(quarters)}`, () =>
        sticker(512, quarters, (g) => {
          g.scale(5.12, 5.12);
          g.lineJoin = "round";
          for (const part of patchParts(patch)) {
            g.beginPath();
            for (const [x, y] of part.points) g.lineTo(x - 50, y - 50);
            if ("fill" in part) {
              g.fillStyle = css(part.fill);
              g.fill();
            } else {
              if (part.closed) g.closePath();
              g.strokeStyle = css(part.stroke);
              g.lineWidth = part.width;
              g.stroke();
            }
          }
        }),
      ),
  };
}
export type Materials = ReturnType<typeof materials>;

export const cylinder = (top: number, bottom: number, long: number, sides = 72): THREE.CylinderGeometry => new THREE.CylinderGeometry(top, bottom, long, sides);
export const box = (x: number, y: number, z: number): THREE.BoxGeometry => new THREE.BoxGeometry(x, y, z);

/** Something printed on a round hull running along z, its middle at this angle round it: 0 underneath, then by the east side to the top. */
export function printed(kit: Kit, material: THREE.Material, radius: number, size: number, middle: number, z = 0): void {
  const arc = size / radius;
  kit.put(new THREE.CylinderGeometry(radius + 0.006, radius + 0.006, size, 16, 1, true, middle - arc / 2, arc), material, chain(move(0, 0, z), ALONG_Z), 0);
}

/** A module's badge on the top or the bottom of its hull, reading as on the game's screen however the module is turned. */
export function badgeOn(kit: Kit, mat: Materials, m: ModulePart, radius: number, size: number, where: "top" | "bottom"): void {
  const turned = m.turn / 90;
  printed(kit, mat.badge(m.type, where === "top" ? 2 - turned : turned), radius, size, where === "top" ? PI : 0);
}

/** A flat badge, face up, reading as on the game's screen. */
export function badgeFlat(kit: Kit, mat: Materials, m: ModulePart, size: number, x: number, y: number, z: number): void {
  kit.put(new THREE.PlaneGeometry(size, size), mat.badge(m.type, -m.turn / 90), chain(move(x, y, z), new THREE.Matrix4().makeRotationX(-PI / 2)), 0);
}
