// Spacecraft drawn as closed hulls in the Illustrated look (#271), from their
// look and berth (spacecraftLook.ts). Each is drawn lying along x, its docking
// end at (0, 0), then turned to lie as it's docked. No image files.
import { Container, Graphics } from "pixi.js";
import type { MissionPatch, Station } from "../sim";
import { type Point } from "./geometry";
import { nightTint } from "./moduleView";
import { hardware } from "./palette";
import { patchParts } from "./patchArt";
import { berthOf, departing, DEPARTURE_FADE_MS, DEPARTURE_MS, spacecraftLook, undocked, type Berth, type SpacecraftKind, type SpacecraftLook } from "./spacecraftLook";

export interface SpacecraftDrawing {
  g: Container;
  /** Sets how much of the view is in night, 0 to 1. */
  night(n: number): void;
  /** Turns its lights on or off. */
  lights(on: boolean): void;
}

/** Where along each kind its name goes, clear of its patch, and how wide its body is there. */
export const NAME_AT: Record<SpacecraftKind, number> = { crew: 66, cargo: 42, liner: 80, payload: 24, "large-payload": 26 };

/** Where its lights are: along it, and to either side. */
const LIGHTS: Record<SpacecraftKind, [number, number][]> = {
  crew: [[47, 19], [82, 17]],
  cargo: [[16, 13], [74, 11]],
  liner: [[34, 17], [122, 12]],
  payload: [[52, 13], [70, 13]],
  "large-payload": [[56, 13], [74, 13]],
};
/** A round body seen from above, darker towards its sides. Its outline runs down one side from the docking end, as [along, half its width]. */
function body(g: Graphics, sides: [number, number][], colour: number, edge: number): void {
  const outline = (k: number) => [...sides.map(([x, y]) => [x, y * k]), ...[...sides].reverse().map(([x, y]) => [x, -y * k])].flat();
  g.poly(outline(1)).fill(colour);
  // Shaded a step at a time: the whole in the edge colour, then lighter towards the middle.
  g.poly(outline(1)).fill({ color: edge, alpha: 0.75 });
  for (const k of [0.86, 0.7, 0.5, 0.28]) g.poly(outline(k)).fill({ color: colour, alpha: 0.42 });
  g.poly(outline(1)).stroke({ width: 1, color: hardware.steel, join: "round" });
}

/** A block across the hull, `half` either side of the middle. */
const block = (g: Graphics, from: number, to: number, half: number): Graphics => g.rect(from, -half, to - from, half * 2);
/** The same on each side, from `near` to `far` off the middle. */
const pair = (g: Graphics, from: number, to: number, near: number, far: number): Graphics => g.rect(from, near, to - from, far - near).rect(from, -far, to - from, far - near);

/** The collar that docks. */
const collar = (g: Graphics, half: number) => block(g, 0, 5, half).fill(hardware.steel).stroke({ width: 1, color: hardware.grey });

/** Solar cells lying along the hull. */
function cells(g: Graphics, from: number, to: number, near: number, far: number): void {
  pair(g, from, to, near, far).fill(hardware.solarCell).stroke({ width: 0.8, color: hardware.grey });
  for (let x = from + 7; x < to - 2; x += 7) for (const s of [-1, 1]) g.moveTo(x, s * near).lineTo(x, s * far);
  g.stroke({ width: 0.7, color: hardware.grey, alpha: 0.6 });
}

/** A module carrier: the bus that flies a module or a payload to the station, `from` its front. */
export const CARRIER_LENGTH = 30;
function carrier(g: Graphics, from: number): void {
  block(g, from - 4, from, 9).fill(hardware.steel);
  block(g, from, from + 22, 15).fill(hardware.grey).stroke({ width: 1, color: hardware.steel });
  cells(g, from + 2, from + 20, 9, 14);
  g.circle(from + 11, 0, 6.5).fill(hardware.blanket).stroke({ width: 1, color: hardware.steel });
  g.circle(from + 11, 0, 2).fill(hardware.blanketShade);
  for (const y of [-6, 6]) g.poly([from + 22, y - 2, from + CARRIER_LENGTH, y - 4, from + CARRIER_LENGTH, y + 4, from + 22, y + 2]).fill(hardware.steel);
}

const HULLS: Record<SpacecraftKind, (g: Graphics) => void> = {
  crew(g) {
    // The trunk, with solar cells wrapped round its flanks.
    body(g, [[49, 18], [84, 18]], hardware.blanket, hardware.blanketShade);
    cells(g, 53, 81, 13.5, 17.5);
    collar(g, 9);
    // The cone, and the heat shield behind it.
    body(g, [[5, 10], [12, 11.5], [44, 20], [47, 20]], hardware.blanket, hardware.blanketShade);
    block(g, 46, 50, 20).fill(hardware.steel);
    // Windows, and thruster pods by the shield.
    for (const s of [-1, 1]) g.poly([11, s * 4, 17, s * 5, 17, s * 10, 11, s * 8]).fill(hardware.glass).stroke({ width: 0.8, color: hardware.grey });
    pair(g, 38, 43, 14.5, 16.8).fill(hardware.steel);
  },
  cargo(g) {
    collar(g, 9);
    body(g, [[5, 9], [13, 13], [70, 13]], hardware.blanket, hardware.blanketShade);
    for (const x of [16, 66]) g.moveTo(x, -13).lineTo(x, 13);
    g.stroke({ width: 1, color: hardware.blanketShade });
    // Its wings, folded back along it on two hinges.
    for (const x of [24, 58]) block(g, x, x + 3, 16).fill(hardware.steel);
    block(g, 23, 62, 13).fill({ color: hardware.blanket, alpha: 0.9 });
    cells(g, 20, 66, 14.5, 20.5);
    // The service section and its engine.
    block(g, 70, 78, 11).fill(hardware.steel).stroke({ width: 1, color: hardware.grey });
    g.poly([78, -4, 84, -7, 84, 7, 78, 4]).fill(hardware.grey).stroke({ width: 0.8, color: hardware.steel });
  },
  liner(g) {
    collar(g, 9);
    // Fins under a long smooth hull.
    for (const s of [-1, 1]) g.poly([98, s * 14, 126, s * 19.5, 130, s * 19.5, 124, s * 11]).fill(hardware.steel);
    body(g, [[5, 9], [14, 12.5], [26, 15.5], [42, 17.5], [92, 17.5], [112, 14.5], [126, 11]], hardware.radiatorPanel, hardware.blanketShade);
    // A dark band down each side with a window for every seat in it.
    pair(g, 28, 100, 10.5, 15).fill(hardware.steel);
    for (let x = 34; x < 98; x += 16) pair(g, x, x + 9, 11.4, 14.1).fill(hardware.windowLight);
    for (const s of [-1, 1]) g.poly([13, s * 2, 20, s * 2, 20, s * 9, 13, s * 7]).fill(hardware.glass);
    for (const y of [-5, 5]) g.poly([126, y - 2.5, 132, y - 4, 132, y + 4, 126, y + 2.5]).fill(hardware.grey).stroke({ width: 0.8, color: hardware.steel });
  },
  payload: (g) => crate(g, 45, 16),
  "large-payload": (g) => crate(g, 49, 19),
};

/** A sponsor's experiment strapped into its crate, on its carrier. */
function crate(g: Graphics, to: number, half: number): void {
  carrier(g, to + 5);
  collar(g, 9);
  block(g, 5, to, half).fill(hardware.steel).stroke({ width: 1.2, color: hardware.blanketShade });
  g.roundRect(9, -half + 4, to - 13, half * 2 - 8, 3).fill(hardware.blanket).stroke({ width: 1, color: hardware.blanketShade });
  for (const x of [15, to - 10]) g.moveTo(x, -half).lineTo(x, half);
  g.stroke({ width: 1.6, color: hardware.grey });
}

/** A Mission patch sewn on a hull, `size` across, its middle at (0, 0). */
function drawPatch(patch: MissionPatch, size: number): Graphics {
  const g = new Graphics();
  const k = size / 100;
  for (const part of patchParts(patch)) {
    const points = part.points.map(([x, y]) => ({ x: (x - 50) * k, y: (y - 50) * k }));
    if ("fill" in part) g.poly(points).fill(part.fill);
    else g.poly(points, part.closed).stroke({ width: Math.max(0.6, part.width * k), color: part.stroke, join: "round" });
  }
  g.label = "Mission patch";
  return g;
}

/** A spacecraft at its berth. */
export function drawSpacecraft(look: SpacecraftLook, berth: Berth): SpacecraftDrawing {
  const g = new Container();
  const angle = Math.atan2(berth.out[1], berth.out[0]);
  g.position.set(berth.at.x, berth.at.y);
  g.rotation = angle;
  const hull = new Graphics();
  HULLS[look.kind](hull);
  for (const [x, y] of LIGHTS[look.kind]) for (const s of [-1, 1]) hull.circle(x, s * y, 1.6).fill(hardware.glass);
  g.addChild(hull);
  const tinted: Graphics[] = [hull];
  if (look.patch) {
    // Upright on screen, whichever way the capsule lies.
    const patch = drawPatch(look.patch, 25);
    patch.position.set(31, 0);
    patch.rotation = -angle;
    g.addChild(patch);
    tinted.push(patch);
  }
  const lamps = new Graphics();
  for (const [x, y] of LIGHTS[look.kind]) for (const s of [-1, 1]) lamps.circle(x, s * y, 4.5).fill({ color: hardware.windowLight, alpha: 0.35 }).circle(x, s * y, 2).fill(0xffffff);
  lamps.label = "Lights";
  lamps.visible = false;
  g.addChild(lamps);
  g.label = "Spacecraft";
  return {
    g,
    night: (n) => tinted.forEach((t) => (t.tint = nightTint(n))),
    lights: (on) => void (lamps.visible = on),
  };
}

/** The carrier behind a module flying in: `at` the middle of the module's far side, facing `out`. */
export function drawCarrier(at: Point, out: [number, number]): Graphics {
  const g = new Graphics();
  carrier(g, 5);
  g.position.set(at.x, at.y);
  g.rotation = Math.atan2(out[1], out[0]);
  g.label = "Module carrier";
  return g;
}

export interface Departures {
  layer: Container;
  /** Sends off whatever undocked between two moments of the same campaign. */
  watch(before: Station, after: Station, now: number): void;
  /** Moves them on; true while any are still in view. */
  animate(now: number, night: number, still: boolean): boolean;
  clear(): void;
}

/** Spacecraft flying off after they've undocked: they've left the station, so the view keeps them until they're gone. */
export function createDepartures(): Departures {
  const layer = new Container();
  let flying: { drawing: SpacecraftDrawing; berth: Berth; start: number }[] = [];
  const drop = (f: (typeof flying)[number]) => f.drawing.g.destroy({ children: true });
  return {
    layer,
    watch(before, after, now) {
      for (const m of undocked(before, after)) {
        const look = spacecraftLook(before, m);
        if (!look) continue;
        const berth = berthOf(m, look.kind);
        const drawing = drawSpacecraft(look, berth);
        drawing.lights(true);
        layer.addChild(drawing.g);
        flying.push({ drawing, berth, start: now });
      }
    },
    animate(now, night, still) {
      flying = flying.filter((f) => {
        const t = (now - f.start) / (still ? DEPARTURE_FADE_MS : DEPARTURE_MS);
        if (t >= 1) {
          drop(f);
          return false;
        }
        const { out, alpha } = departing(Math.max(0, t), still);
        f.drawing.g.position.set(f.berth.at.x + f.berth.out[0] * out, f.berth.at.y + f.berth.out[1] * out);
        f.drawing.g.alpha = alpha;
        f.drawing.night(night);
        return true;
      });
      return flying.length > 0;
    },
    clear() {
      flying.forEach(drop);
      flying = [];
    },
  };
}
