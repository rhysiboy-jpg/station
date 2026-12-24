// What's inside a room, drawn (#331, #332, #333): its fittings (interior.ts) and
// the equipment in its slots, as a few big objects with dark outlines, raised
// off the wall they're fixed to. Everything is strapped, clipped or bolted.
// Each is drawn upright on screen whichever way its module is turned, so its
// lower edge always falls down the screen.
import { Graphics, Matrix, type GraphicsContext } from "pixi.js";
import type { EquipmentTypeId } from "../sim";
import { hardwareLook } from "./equipmentLook";
import type { Rect } from "./geometry";
import type { Fitting } from "./interior";
import { blend, hardware } from "./palette";
import { disc, rounded } from "./shapes";

const INK = hardware.ink;
/** The outline round an object, and round its parts. */
const EDGE = { width: 1, color: INK, join: "bevel" } as const;
const FINE = { width: 0.7, color: INK, join: "bevel" } as const;
/** How far an object stands off its wall: how much of its lower edge shows. */
const RAISED = 1.8;

/** A raised box with its top left at (x, y): its shadow, its lower edge and its face. The lower edge is part of its height. */
function box(g: Graphics, x: number, y: number, w: number, h: number, colour: number, radius = 2, raised = RAISED): Graphics {
  rounded(g, x + 1, y + 1.5, w, h, radius).fill({ color: INK, alpha: 0.28 });
  rounded(g, x, y, w, h, radius).fill(blend(colour, INK, 0.42)).stroke(EDGE);
  return rounded(g, x, y, w, h - raised, radius).fill(colour).stroke(EDGE);
}

/** A line with a dark edge: a rail, a pipe, a strap. */
function edged(g: Graphics, points: [number, number][], width: number, colour: number, edge = 1.2): Graphics {
  for (const pass of [width + edge, width]) {
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke({ width: pass, color: pass > width ? INK : colour, cap: "round", join: "round" });
  }
  return g;
}

/** A handrail between two points. */
export const rail = (g: Graphics, x1: number, y1: number, x2: number, y2: number): Graphics => edged(g, [[x1, y1], [x2, y2]], 1.6, hardware.rail);

const strap = (g: Graphics, x1: number, y1: number, x2: number, y2: number): Graphics => edged(g, [[x1, y1], [x2, y2]], 0.9, hardware.strap, 0.7);

/** Draws in a frame turned by `angle` and then moved to (x, y), within the one being drawn in now. */
function within(g: Graphics, x: number, y: number, angle: number, draw: () => void): void {
  g.save();
  g.setTransform(g.context.getTransform().append(new Matrix().rotate(angle).translate(x, y)));
  draw();
  g.restore();
}

/** Draws at a fitting's place as it's seen on screen, (0, 0) its top left, and gives its size there. */
function upright(g: Graphics, f: Rect, rotation: number, draw: (w: number, h: number) => void): void {
  const turned = rotation % 180 !== 0;
  const [w, h] = turned ? [f.h, f.w] : [f.w, f.h];
  const angle = (-rotation * Math.PI) / 180;
  const [s, c] = [Math.sin(angle), Math.cos(angle)];
  within(g, f.x + f.w / 2 - (c * w - s * h) / 2, f.y + f.h / 2 - (s * w + c * h) / 2, angle, () => draw(w, h));
}

/** Carries on drawing with (0, 0) the start of an object's longer side, and gives how long and deep it is: so one drawing does for a tall one and a wide one. */
function lengthways(g: Graphics, w: number, h: number, draw: (long: number, deep: number) => void): void {
  if (h > w) within(g, w, 0, Math.PI / 2, () => draw(h, w));
  else draw(w, h);
}

/** A leafy plant growing from (x, y), leaning by `angle` from straight up. */
function plant(g: Graphics, x: number, y: number, angle: number, size: number): void {
  for (const [lean, colour] of [[-0.8, hardware.leaf], [0.8, hardware.leaf], [0, hardware.leafBright]] as const) {
    const [s, c] = [Math.sin(angle + lean) * size, -Math.cos(angle + lean) * size];
    const [px, py] = [-c * 0.36, s * 0.36];
    g.moveTo(x, y).quadraticCurveTo(x + s * 0.5 + px, y + c * 0.5 + py, x + s, y + c).quadraticCurveTo(x + s * 0.5 - px, y + c * 0.5 - py, x, y);
    g.fill(colour).stroke(FINE);
  }
}

/** A fan in its round housing. */
function fan(g: Graphics, cx: number, cy: number, r: number): void {
  disc(g, cx, cy, r).fill(hardware.screen).stroke(FINE);
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5 + 0.3;
    const [s, c] = [Math.cos(a), Math.sin(a)];
    g.moveTo(cx, cy).quadraticCurveTo(cx + (s - c * 0.75) * r * 0.6, cy + (c + s * 0.75) * r * 0.6, cx + s * r * 0.9, cy + c * r * 0.9).quadraticCurveTo(cx + (s + c * 0.35) * r * 0.6, cy + (c - s * 0.35) * r * 0.6, cx, cy);
  }
  g.fill(hardware.fan);
  disc(g, cx, cy, r * 0.24).fill(hardware.badge).stroke(FINE);
}

/** A spacesuit held on its stand, facing out. */
function suit(g: Graphics, w: number, h: number): void {
  const cx = w / 2;
  const white = hardware.spacesuit;
  edged(g, [[cx - 2.2, h * 0.7], [cx - 2.4, h - 1.6]], 2.4, white);
  edged(g, [[cx + 2.2, h * 0.7], [cx + 2.4, h - 1.6]], 2.4, white);
  edged(g, [[cx - 3.4, h * 0.45], [cx - 4.8, h * 0.72]], 2, white);
  edged(g, [[cx + 3.4, h * 0.45], [cx + 4.8, h * 0.72]], 2, white);
  rounded(g, cx - 3.8, h * 0.36, 7.6, h * 0.42, 2).fill(white).stroke(EDGE);
  rounded(g, cx - 1.9, h * 0.52, 3.8, 2.2, 0.5).fill(hardware.steel);
  disc(g, cx, h * 0.24, 3.2).fill(white).stroke(EDGE);
  rounded(g, cx - 2.2, h * 0.24 - 1.5, 4.4, 2.8, 1.3).fill(hardware.glass);
}

const POUCHES = [hardware.brick, hardware.ochre, hardware.moss, hardware.mauve];

export function drawFitting(g: Graphics, f: Fitting, rotation: number): void {
  upright(g, f, rotation, (w, h) => {
    switch (f.kind) {
      case "sleeping-bag": {
        // A bag on its board, held down by two straps, with a reading light at its head.
        box(g, 0, 0, w, h, hardware.cloth, 3);
        lengthways(g, w, h - RAISED, (long, deep) => {
          rounded(g, 1.8, 1.8, long - 3.6, deep - 3.6, 2.5).fill(blend(hardware.bunk, INK, 0.55));
          rounded(g, 5.5, 2.4, long - 7.8, deep - 4.8, 3.2).fill(hardware.bunk).stroke(FINE);
          rounded(g, 2.6, deep / 2 - 2, 1.8, 4, 0.8).fill(hardware.windowLight);
          for (const x of [long * 0.52, long * 0.76]) strap(g, x, 2, x, deep - 2);
        });
        break;
      }
      case "bed": {
        // An ordinary bed: there's gravity to lie in it by.
        box(g, 0, 0, w, h, hardware.cloth, 2.5);
        lengthways(g, w, h - RAISED, (long, deep) => {
          rounded(g, 1.8, 1.8, 4.6, deep - 3.6, 1.6).fill(hardware.blanket).stroke(FINE);
          rounded(g, 7.4, 1.6, long - 9.2, deep - 3.2, 2).fill(hardware.bunk).stroke(FINE);
        });
        break;
      }
      case "food-station": {
        box(g, 0, 0, w, h, hardware.panel, 2.5);
        lengthways(g, w, h - RAISED, (long, deep) => {
          // The warmer's window and its dial.
          rounded(g, 2.2, 2.2, 9.5, deep * 0.48, 1).fill(hardware.screen).stroke(FINE);
          rounded(g, 3.6, 3.6, 6.7, deep * 0.48 - 2.8, 0.6).fill(hardware.windowLight);
          disc(g, 5.2, deep - 3.8, 1.9).fill(hardware.blanket).stroke(FINE);
          disc(g, 10, deep - 3.8, 1.2).fill(hardware.steel);
          // Food pouches, clipped on under a strap.
          const across = Math.floor((long - 15) / 6.6);
          for (let i = 0; i < across * 2; i++) {
            const [x, y] = [14.4 + (i % across) * 6.6, i < across ? 2 : deep / 2 + 0.6];
            rounded(g, x, y, 5.4, deep / 2 - 2.8, 1).fill(POUCHES[(i + (i < across ? 0 : 2)) % POUCHES.length]!).stroke(FINE);
            g.rect(x + 1.2, y + 1.6, 3, 1.2).fill(hardware.blanket);
          }
          strap(g, 13.4, deep / 2, long - 1.6, deep / 2);
        });
        break;
      }
      case "tank": {
        box(g, 0, 0, w, h, hardware.panel, Math.min(w, h) / 2 - 0.5);
        lengthways(g, w, h - RAISED, (long, deep) => {
          rounded(g, deep * 0.5, 1.8, long - deep, 1.6, 0.8).fill({ color: 0xffffff, alpha: 0.55 });
          for (const x of [long * 0.34, long * 0.66]) strap(g, x, 0.6, x, deep - 0.6);
          disc(g, long / 2, deep / 2, 1.7).fill(hardware.brick).stroke(FINE);
        });
        break;
      }
      case "fan":
        box(g, 0, 0, w, h, hardware.panel, 2.5);
        fan(g, w / 2, (h - RAISED) / 2, Math.min(w, h - RAISED) / 2 - 1.6);
        break;
      case "planter": {
        // A tray under a bar of grow lights, plants leaning to the light.
        box(g, 0, 0, w, h, hardware.panel, 2.5);
        lengthways(g, w, h - RAISED, (long, deep) => {
          rounded(g, 1.6, 1.6, long - 3.2, deep - 3.2, 1.6).fill(blend(hardware.leaf, INK, 0.55));
          rounded(g, 2.4, 2.4, long - 4.8, 2.6, 1.2).fill(hardware.growGlow);
          rounded(g, 3.2, 3, long - 6.4, 1.1, 0.5).fill({ color: hardware.badge, alpha: 0.85 });
          const count = Math.floor((long - 4) / 8.4);
          for (let i = 0; i < count; i++) plant(g, ((i + 0.5) * long) / count, deep - 2.4, i % 2 ? 0.2 : -0.2, deep * 0.52);
        });
        break;
      }
      case "tools": {
        box(g, 0, 0, w, h, hardware.roomMaking, 2.5);
        lengthways(g, w, h - RAISED, (long, deep) => {
          const mid = deep / 2;
          // A spanner, a screwdriver, pliers and a hammer, held flat by one strap.
          edged(g, [[7, mid + 4], [7, mid - 2.5]], 1.8, hardware.panel);
          disc(g, 7, mid - 3.6, 2.3).fill(hardware.panel).stroke(FINE);
          disc(g, 7, mid - 4.2, 0.9).fill(INK);
          edged(g, [[long * 0.38, mid - 4.8], [long * 0.38, mid]], 1.2, hardware.panel);
          rounded(g, long * 0.38 - 1.7, mid - 0.6, 3.4, 5.4, 1.2).fill(hardware.brick).stroke(FINE);
          for (const s of [-1, 1]) edged(g, [[long * 0.62 - s * 1.2, mid - 5], [long * 0.62, mid - 1.6], [long * 0.62 + s * 2, mid + 4.6]], 1.3, s < 0 ? hardware.ochre : hardware.grey);
          edged(g, [[long - 8, mid - 3], [long - 8, mid + 4.8]], 1.7, hardware.ochre);
          rounded(g, long - 12, mid - 5.4, 8, 3.2, 0.8).fill(hardware.panel).stroke(FINE);
          strap(g, 2, mid + 1, long - 2, mid + 1);
        });
        break;
      }
      case "glovebox": {
        box(g, 0, 0, w, h, hardware.badge, 3);
        lengthways(g, w, h - RAISED, (long, deep) => {
          // Its window, a sample behind it, and two gloves reaching in from the ports below.
          rounded(g, 2.6, 2.2, long - 5.2, deep * 0.55, 2.4).fill(blend(hardware.glass, hardware.water, 0.55)).stroke(FINE);
          rounded(g, 5, 3.4, long * 0.3, 1.3, 0.6).fill({ color: 0xffffff, alpha: 0.5 });
          rounded(g, long / 2 - 2, 4.6, 4, deep * 0.3, 0.9).fill(hardware.mauve).stroke(FINE);
          for (const x of [long * 0.27, long * 0.73]) {
            disc(g, x, deep - 4.2, 3.4).fill(hardware.rackFace).stroke(FINE);
            rounded(g, x - 2, deep * 0.38, 4, deep * 0.4, 1.9).fill(hardware.blanket).stroke(FINE);
          }
        });
        break;
      }
      case "suit":
        suit(g, w, h);
        break;
      case "console": {
        box(g, 0, 0, w, h, hardware.panel, 2.5);
        lengthways(g, w, h - RAISED, (long, deep) => {
          screen(g, 2.2, 2.2, long / 2 - 3.2, deep - 4.4);
          screen(g, long / 2 + 1, 2.2, long / 2 - 3.2, deep - 4.4, hardware.windowLight);
        });
        break;
      }
      case "foot-loops":
        lengthways(g, w, h, (long, deep) => {
          const count = Math.floor(long / 7.4);
          for (let i = 0; i < count; i++) {
            const x = ((i + 0.5) * long) / count;
            edged(g, [[x - 2.4, deep - 1], [x - 1.5, 1.2], [x + 1.5, 1.2], [x + 2.4, deep - 1]], 1.4, hardware.rail);
          }
        });
        break;
      case "bag": {
        box(g, 0, 0, w, h, (Math.round(f.x + f.y) % 2 ? hardware.cloth : hardware.brick), 3);
        lengthways(g, w, h - RAISED, (long, deep) => {
          for (const y of [deep * 0.34, deep * 0.7]) strap(g, 1, y, long - 1, y);
        });
        break;
      }
      case "bearing": {
        // The joint the ring spins on.
        const [cx, cy, r] = [w / 2, h / 2, w / 2 - 0.5];
        disc(g, cx + 1, cy + 2, r).fill({ color: INK, alpha: 0.28 });
        disc(g, cx, cy, r).fill(hardware.grey).stroke(EDGE);
        disc(g, cx, cy, r * 0.62).fill(hardware.steel).stroke(EDGE);
        disc(g, cx, cy, r * 0.28).fill(hardware.panel).stroke(EDGE);
        for (let i = 0; i < 8; i++) disc(g, cx + Math.cos((i * Math.PI) / 4) * r * 0.81, cy + Math.sin((i * Math.PI) / 4) * r * 0.81, 1);
        g.fill(INK);
        break;
      }
      case "rack":
        break;
    }
  });
}

/** A lit screen with a few lines on it. */
function screen(g: Graphics, x: number, y: number, w: number, h: number, text = hardware.screenText): Graphics {
  rounded(g, x, y, w, h, 1).fill(hardware.screen).stroke(FINE);
  const lines = Math.max(1, Math.floor((h - 1.6) / 2.4));
  for (let i = 0; i < lines; i++) g.rect(x + 1.6, y + 1.5 + i * 2.4, (w - 3.2) * [0.85, 0.55, 0.7][i % 3]!, 1);
  return g.fill(text);
}

/** An empty slot: a dashed outline where a piece of equipment would go. */
export function drawEmptySlot(g: Graphics, { x, y, w, h }: Rect): void {
  const [l, t, r, b] = [x + 1, y + 1, x + w - 1, y + h - 1];
  const dashes = (from: number, to: number, line: (a: number, z: number) => void) => {
    const count = Math.max(2, Math.round((to - from) / 5));
    const step = (to - from) / (count - 0.4);
    for (let i = 0; i < count; i++) line(from + i * step, from + (i + 0.6) * step);
  };
  for (const yy of [t, b]) dashes(l, r, (a, z) => g.moveTo(a, yy).lineTo(z, yy));
  for (const xx of [l, r]) dashes(t, b, (a, z) => g.moveTo(xx, a).lineTo(xx, z));
  g.stroke({ width: 1.1, color: INK, alpha: 0.55 });
}

/** The equipment in a slot: a raised box whose face says what it is. Its lamp goes over it: `drawRackLamp`. */
export function drawRack(g: Graphics, f: Rect, equipment: EquipmentTypeId, rotation: number): Graphics {
  const look = hardwareLook(equipment);
  const lamp = new Graphics();
  upright(g, f, rotation, (w, h) => {
    box(g, 0, 0, w, h, look.body, 2);
    const deep = h - RAISED;
    // Better versions of a piece have a pale frame bolted round them.
    if (look.improved) {
      rounded(g, 1.3, 1.3, w - 2.6, deep - 2.6, 1.5).stroke({ width: 1.3, color: hardware.badge });
      for (const x of [2.2, w - 2.2]) for (const y of [2.2, deep - 2.2]) disc(g, x, y, 1);
      g.fill(hardware.badge);
    }
    const [cx, cy] = [w / 2, deep / 2];
    const r = Math.min(w, deep) / 2 - (look.improved ? 3.6 : 2.2);
    let lights: [number, number][] = [[w - 2.8, deep - 2.8]];
    switch (look.style) {
      case "cells":
        for (let i = 0; i < 3; i++) {
          const x = 2.4 + (i * (w - 4)) / 3;
          rounded(g, x + (w - 4) / 12, 1.6, (w - 4) / 6, 2, 0.5).fill(hardware.grey);
          rounded(g, x, 3, (w - 4) / 3 - 1, deep - 5.4, 1).fill(hardware.panel).stroke(FINE);
          g.rect(x + 1, 3 + (deep - 5.4) * 0.45, (w - 4) / 3 - 3, (deep - 5.4) * 0.45).fill(hardware.moss);
        }
        break;
      case "vents":
        fan(g, cx, cy, r);
        break;
      case "drum":
        // A water drum, its level showing, and a tap.
        rounded(g, cx - r * 0.72, cy - r, r * 1.44, r * 2, r * 0.6).fill(hardware.water).stroke(FINE);
        rounded(g, cx - r * 0.42, cy - r * 0.66, r * 0.3, r * 1.3, r * 0.15).fill({ color: 0xffffff, alpha: 0.65 });
        for (const y of [cy - r * 0.45, cy + r * 0.45]) g.moveTo(cx - r * 0.72, y).lineTo(cx + r * 0.72, y);
        g.stroke({ width: 0.7, color: INK, alpha: 0.55 });
        break;
      case "drawers":
        // A screen over a row of samples, a light on each.
        screen(g, 2.2, 2.2, w - 4.4, deep * 0.4);
        lights = [];
        for (let i = 0; i < 3; i++) {
          const x = 2.4 + (i * (w - 4)) / 3;
          rounded(g, x, deep * 0.55, (w - 4) / 3 - 1, deep * 0.45 - 2.2, 0.9).fill([hardware.mauve, hardware.pillow, hardware.water][i]!).stroke(FINE);
          lights.push([x + (w - 4) / 6 - 0.5, deep * 0.78]);
        }
        break;
      case "blades": {
        const count = h > 15 ? 4 : 3;
        const pitch = (deep - 4) / count;
        for (let i = 0; i < count; i++) {
          rounded(g, 2.2, 2.4 + i * pitch, w - 4.4, pitch - 1.2, 0.7).fill(hardware.grey).stroke(FINE);
          g.rect(3.6, 2.4 + i * pitch + pitch / 2 - 1.1, w * 0.4, 1).fill(INK);
        }
        lights = Array.from({ length: count }, (_, i) => [w - 4.4, 2.4 + i * pitch + pitch / 2 - 0.6]);
        break;
      }
      case "fabricator":
        // Its print bed behind glass, the head on its rail over a part half made, and a screen.
        lengthways(g, w, deep, (long, across) => {
          const bed = long * 0.58;
          rounded(g, 2.4, 2.4, bed, across - 4.8, 1.5).fill(hardware.screen).stroke(FINE);
          g.moveTo(4, 5.4).lineTo(bed + 0.8, 5.4).stroke({ width: 1.4, color: hardware.grey });
          g.rect(bed * 0.52, 4, 3.2, 4.4).fill(hardware.blanket);
          rounded(g, bed * 0.36, across - 8, 8.5, 4.2, 0.8).fill(hardware.ochre).stroke(FINE);
          screen(g, bed + 5, 2.6, long - bed - 7.4, across * 0.45);
          disc(g, bed + 7.4, across - 4, 1.4).fill(hardware.grey);
        });
        break;
      case "lamps":
        // The grow lights' own box: three bars of light.
        for (let i = 0; i < 3; i++) rounded(g, 3, 3 + (i * (deep - 5)) / 3, w - 6, (deep - 5) / 3 - 1.4, 1).fill(hardware.growGlow).stroke(FINE);
        break;
      case "treadmill":
        // A belt between its rails, and the harness that holds a runner down on it.
        rounded(g, 3, 2, w - 6, deep - 4, 1.4).fill(hardware.steel).stroke(FINE);
        for (let y = 4.4; y < deep - 3; y += 2.6) g.moveTo(4.2, y).lineTo(w - 4.2, y);
        g.stroke({ width: 0.7, color: hardware.grey, alpha: 0.7 });
        for (const x of [2.4, w - 2.4]) edged(g, [[x, 2.4], [x, deep - 2.4]], 1, hardware.panel, 0.8);
        edged(g, [[3, deep * 0.3], [cx, deep * 0.52], [w - 3, deep * 0.3]], 1.2, hardware.brick, 0.8);
        break;
      default:
        rounded(g, 2.4, 2.4, w - 4.8, deep * 0.45, 1).fill(hardware.glass).stroke(FINE);
    }
    for (const [x, y] of lights) disc(lamp, x - w / 2, y - h / 2, 1.2);
  });
  lamp.position.set(f.x + f.w / 2, f.y + f.h / 2);
  lamp.rotation = (-rotation * Math.PI) / 180;
  return lamp.fill(look.light ?? hardware.rackLight);
}

const lamps = new Map<string, GraphicsContext>();

/** A rack's lamp by itself, over the rack `drawRack` draws: what shines on it is the same for every rack of its kind and size. */
export function drawRackLamp(f: Rect, equipment: EquipmentTypeId, rotation: number): Graphics {
  const key = `${equipment}:${rotation}:${f.w}:${f.h}`;
  let context = lamps.get(key);
  if (!context) {
    const rack = new Graphics();
    context = drawRack(rack, f, equipment, rotation).context;
    rack.destroy();
    lamps.set(key, context);
  }
  const lamp = new Graphics(context);
  lamp.position.set(f.x + f.w / 2, f.y + f.h / 2);
  lamp.rotation = (-rotation * Math.PI) / 180;
  return lamp;
}
