// A module drawn as hardware in the Illustrated look (#268, #270), from its look
// (moduleLook.ts) and its fittings (interior.ts). A pressurised module is a
// cutaway: its roof off, the hull cut through round a lit deck, doorways where
// it joins its neighbours. Structure and crates, which hold no air, are drawn
// from outside. All in the module's own frame, then turned to lie as it does,
// so everything is drawn once whichever way it's turned.
import { Container, Graphics, Sprite, Texture } from "pixi.js";
import { MODULE_TYPES, portListOf, type EquipmentTypeId, type ModuleTypeId, type Placement, type Side } from "../sim";
import { grimeTint, multiply } from "./damageLook";
import type { Detail } from "./detail";
import type { EquipmentState } from "./equipmentLook";
import { CELL, hullBounds, hullInset, WALL, WALL_FACE, type Rect } from "./geometry";
import { drawEmptySlot, drawFitting, drawRack, drawRackLamp, rail } from "./fittingsView";
import { fittingsOf, hullSize } from "./interior";
import type { ModuleLook } from "./moduleLook";
import { leftOut } from "./leaveOut";
import { blend, damage, hardware, palette } from "./palette";
import { picture } from "./pictures";

/** What a port joins to: a way through (its hatch open or closed), a solid joint to structure, or nothing yet. */
export type Doorway = "open" | "closed" | "joint" | undefined;

export interface ModuleDrawing {
  g: Container;
  /** Sets how much of the view is in night, 0 to 1: the hull dims and the rooms light up. */
  night(n: number): void;
  /** Each fitted slot's lamp, by slot: set from its equipment's state. */
  lamps: [number, (state: EquipmentState | undefined, blink: boolean) => void][];
}

export interface ModuleDrawOptions {
  /** How much of it to draw, by zoom (#273). */
  detail: Detail;
  /** By port, in data order. */
  doorways: Doorway[];
  slots: readonly (EquipmentTypeId | null)[];
  damagedSlot(index: number): boolean;
  /** An Offline module: its rooms are dark. */
  offline: boolean;
  /** Burnt out (#272): black inside. */
  burnt: boolean;
  /** How grimy its hull is, 0 to 1, and each slot's equipment (#272). */
  grime: number;
  slotGrime(index: number): number;
}

/** Half a doorway's width, and of the collar round it. */
const DOOR = 7;
const COLLAR = 10;
/** The dark outline round a hull (#329). */
const OUTLINE = { width: 1.1, color: hardware.ink };
/** How far a hull stands above its lower edge, which shows below it. */
const LIFT = 2.6;
/** How far its shadow falls, right and down the screen: the sun is always up and to the left. */
const SHADOW: [number, number] = [3, 6];

/** Which of a module's own sides is at the top of the screen, turned as it is. */
const upSide = (rotation: number): Side => (["north", "west", "south", "east"] as const)[rotation / 90]!;

/** A distance across the screen, in the frame of a module turned `rotation`. */
function fromScreen(rotation: number, [x, y]: readonly [number, number]): [number, number] {
  if (rotation === 90) return [y, -x];
  if (rotation === 180) return [-x, -y];
  if (rotation === 270) return [-y, x];
  return [x, y];
}

export function drawIllustratedModule(placement: Placement, look: ModuleLook, options: ModuleDrawOptions): ModuleDrawing {
  const type = MODULE_TYPES[placement.type];
  const { w, h } = hullSize(placement.type);
  const at = hullBounds(placement);
  const gap = hullInset(placement.type);
  const holder = new Container();
  holder.position.set(at.left + at.width / 2, at.top + at.height / 2);
  holder.pivot.set(w / 2, h / 2);
  holder.rotation = (placement.rotation * Math.PI) / 180;

  // Its shadow and the lower edge of its hull fall down the screen, however it's turned.
  const shadow = new Graphics();
  shadow.position.set(...fromScreen(placement.rotation, SHADOW));
  shadow.alpha = SHADOW_ALPHA;
  shadow.label = "Shadow";
  const lift = fromScreen(placement.rotation, [0, LIFT]);
  const up = upSide(placement.rotation);
  const shell = new Graphics();
  const lamps: ModuleDrawing["lamps"] = [];
  const ports = portListOf(placement).map((p, i) => ({ side: p.side, along: (p.side === "north" || p.side === "south" ? p.x : p.y) * CELL + CELL / 2 - gap, docking: p.kind === "docking", doorway: options.doorways[i] }));
  /** A rectangle at a port, from `from` to `to` outward of the hull's edge, `half` either side of its middle. */
  const atPort = (g: Graphics, p: (typeof ports)[number], from: number, to: number, half: number, off = 0): Graphics => {
    const [a, b] = [p.along + off - half, half * 2];
    if (p.side === "north") return g.rect(a, -to, b, to - from);
    if (p.side === "south") return g.rect(a, h + from, b, to - from);
    if (p.side === "west") return g.rect(-to, a, to - from, b);
    return g.rect(w + from, a, to - from, b);
  };
  // A joint to structure: a solid steel collar across the gap, bolted down.
  const joints = (g: Graphics) => {
    for (const p of ports) {
      if (p.doorway !== "joint") continue;
      atPort(g, p, -1, gap, COLLAR).fill(hardware.steel).stroke(OUTLINE);
      if (options.detail === "near") for (const off of [-6, 0, 6]) atPort(g, p, gap / 2 - 1, gap / 2 + 1, 1, off).fill(hardware.grey);
    }
  };

  if (!type.pressurised) {
    // Screens stay lit in Eclipse, unless it's Offline.
    const lit = new Graphics();
    lit.visible = !options.offline;
    if (look.silhouette === "lattice") for (const x of [0, w - 4]) shadow.rect(x, 0, 4, h).fill(hardware.ink);
    else {
      shadow.roundRect(0, 0, w, h, 3).fill(hardware.ink);
      shell.roundRect(lift[0], lift[1], w, h, 3).fill(blend(look.colours.hull, hardware.ink, 0.5)).stroke(OUTLINE);
    }
    drawFrame(shell, lit, look, w, h);
    joints(shell);
    holder.addChild(shadow, shell, lit);
    return { g: holder, night: (n) => void (shell.tint = multiply(nightTint(n), grimeTint(options.grime))), lamps };
  }

  const deck = new Graphics();
  const light = new Container();
  const ways = new Graphics();
  // Collars go under the hull, so each stands out from its wall.
  joints(shell);
  for (const p of ports) if (p.doorway === "open" || p.doorway === "closed") atPort(shell, p, -1, gap, COLLAR).fill(look.colours.hull).stroke(OUTLINE);
  outline(shadow, look, w, h, 0).fill(hardware.ink);
  outline(shell, look, w, h, 0, lift).fill(blend(look.colours.hull, hardware.ink, 0.38)).stroke(OUTLINE);
  outline(shell, look, w, h, 0).fill(look.colours.hull).stroke(OUTLINE);
  // A soft hull is quilted: ribs across its wall.
  if (look.silhouette === "expandable") for (const r of [1.6, 3]) outline(shell, look, w, h, r).stroke({ width: 0.7, color: look.colours.trim, alpha: 0.8 });
  const room = look.colours.room ?? hardware.roomPlain;

  const near = options.detail === "near";
  // Far out, a roof closes it: a module is its silhouette.
  if (options.detail === "far") {
    drawRoof(shell, look, w, h, placement.rotation);
    if (options.burnt) outline(shell, look, w, h, 0).fill({ color: damage.soot, alpha: 0.6 });
    holder.addChild(shadow, shell);
    return { g: holder, night: (n) => void (shell.tint = multiply(nightTint(n), grimeTint(options.grime))), lamps };
  }

  // The room: the face of the wall at the top of the screen, and the floor below it.
  outline(deck, look, w, h, WALL).fill(blend(room, hardware.ink, 0.42));
  floor(deck, look, w, h, up).fill(room);
  // The sun comes over the top and left walls.
  shade(deck, look, w, h, placement.rotation);
  outline(deck, look, w, h, WALL).stroke(OUTLINE);

  // Deck panels, and a runner of light that pools in the middle of the room.
  const along = h > w ? h : w;
  if (near && look.silhouette !== "expandable" && !leftOut("panel lines")) {
    for (let d = WALL + 14; d < along - WALL - 4; d += 14) {
      if (h > w) deck.moveTo(WALL + 1, d).lineTo(w - WALL - 1, d);
      else deck.moveTo(d, WALL + 3).lineTo(d, h - WALL - 3);
    }
    deck.stroke({ width: 0.8, color: hardware.ink, alpha: 0.12 });
  }
  const pool = new Sprite(roomLight(placement.type, look, w, h, near));
  pool.setSize(w, h);
  light.addChild(pool, ways);

  // Doorways through the hull; a port with nothing on it is shut with a steel hatch.
  for (const p of ports) {
    if (p.doorway === "open" || p.doorway === "closed") {
      const from = -WALL - (p.side === up ? WALL_FACE : 0.6);
      atPort(deck, p, from, gap, DOOR).fill(room);
      for (const off of [-DOOR, DOOR]) atPort(deck, p, from, gap, 0.5, off).fill(hardware.ink);
      atPort(ways, p, -WALL, gap, DOOR).fill({ color: hardware.roomLight, alpha: 0.2 });
    } else atPort(shell, p, -WALL + 1, 0, DOOR).fill(hardware.steel).stroke({ width: 0.8, color: hardware.ink });
    // A docking port has a collar round its hatch (#334), whatever's on it.
    if (p.docking) atPort(shell, p, 0, gap - 0.5, DOOR + 3).fill(hardware.grey).stroke({ width: 0.9, color: hardware.ink });
  }

  const inside = new Container();
  const windows = near && look.details.includes("windows") ? new Graphics() : undefined;
  if (windows) drawDetails(new Graphics(), look, ports, w, h, windows);
  inside.addChild(
    picture(`room:${placement.type}:${placement.rotation}${placement.formerPorts ? ":former" : ""}`, 2, () => {
      const g = new Graphics();
      drawDetails(g, look, ports, w, h);
      for (const f of fittingsOf(placement.type, placement.formerPorts)) if (f.kind !== "rack") drawFitting(g, f, placement.rotation);
      return g;
    }),
  );
  // Wear and damage over the equipment.
  const marks = new Graphics();
  const rackLamps: Graphics[] = [];
  for (const f of fittingsOf(placement.type, placement.formerPorts)) {
    if (f.kind !== "rack") continue;
    const slot = f.slot ?? 0;
    const equipment = options.slots[slot] ?? null;
    if (!equipment) {
      inside.addChild(slotPicture(f, `empty`, (g, at) => drawEmptySlot(g, at)));
      continue;
    }
    inside.addChild(slotPicture(f, `${equipment}:${placement.rotation}`, (g, at) => drawRack(g, at, equipment, placement.rotation).destroy()));
    if (options.burnt) marks.rect(f.x, f.y, f.w, f.h).fill({ color: damage.soot, alpha: 0.8 });
    else if (options.slotGrime(slot) > 0) marks.rect(f.x, f.y, f.w, f.h).fill({ color: hardware.grime, alpha: 0.45 * options.slotGrime(slot) });
    if (options.damagedSlot(slot)) {
      marks.moveTo(f.x, f.y).lineTo(f.x + f.w, f.y + f.h).moveTo(f.x + f.w, f.y).lineTo(f.x, f.y + f.h).stroke({ width: 1.8, color: palette.danger });
    }
    if (options.damagedSlot(slot) || !near) continue;
    const lamp = drawRackLamp(f, equipment, placement.rotation);
    lamp.alpha = LAMP_OFF;
    lamp.label = "Rack light";
    rackLamps.push(lamp);
    lamps.push([slot, (state, blink) => void (lamp.alpha = state?.light === "on" || (state?.light === "blinking" && blink) ? 1 : LAMP_OFF)]);
  }
  inside.addChild(marks, ...rackLamps);
  let deckTint = 0xffffff;
  // Offline: the room lights are out.
  if (options.offline) {
    light.visible = false;
    if (windows) windows.visible = false;
    deckTint = 0x707680;
    inside.tint = 0x8c929c;
  }
  // Burnt out: the room is charred, and soot has stained the hull.
  if (options.burnt) {
    deckTint = 0x35332f;
    inside.tint = 0x5a5550;
    outline(shell, look, w, h, 0).fill({ color: damage.soot, alpha: 0.45 });
  }
  if (near) drawScuffs(shell, options.grime, ports, w, h);
  shell.label = "Hull";
  deck.label = "Deck";
  light.label = "Room light";
  inside.label = "Fittings";
  holder.addChild(shadow, shell, deck, light, inside);
  if (windows) {
    windows.label = "Window glow";
    holder.addChild(windows);
  }
  return {
    g: holder,
    night: (n) => {
      shell.tint = multiply(nightTint(n), grimeTint(options.grime));
      // Sunlit by day; by night the floor falls dark and the room's own lights pool on it.
      deck.tint = multiply(deckTint, blend(0xffffff, NIGHT_ROOM, n));
      light.alpha = 0.15 + 0.85 * n;
      shadow.alpha = SHADOW_ALPHA * (1 - 0.5 * n);
      if (windows) windows.alpha = n;
    },
    lamps,
  };
}

/** What's in a slot, drawn as if its corner were (0, 0), so one picture does for every slot that size. */
function slotPicture(f: Rect, key: string, draw: (g: Graphics, at: Rect) => void): Container {
  const p = picture(`slot:${key}:${f.w}:${f.h}`, 2, () => {
    const g = new Graphics();
    draw(g, { x: 0, y: 0, w: f.w, h: f.h });
    return g;
  });
  p.position.set(f.x, f.y);
  return p;
}

const LAMP_OFF = 0.15;
const SHADOW_ALPHA = 0.42;
/** What's left of a floor's colour in Eclipse, before the room's lights. */
const NIGHT_ROOM = 0xa6a6b4;

/** Scuffs along a worn hull's walls, more of them the grimier it is: always in the same places, so they build up. */
function drawScuffs(g: Graphics, grime: number, ports: Port[], w: number, h: number): void {
  const count = Math.round(grime * 14);
  for (let i = 0; i < count; i++) {
    const side = ["west", "east", "north", "south"][i % 4]!;
    const upright = i % 4 < 2;
    const long = 5 + (i % 3) * 3;
    const d = 8 + ((i * 0.618 + 0.21) % 1) * ((upright ? h : w) - 16 - long);
    if (ports.some((p) => p.side === side && p.along + COLLAR > d && p.along - COLLAR < d + long)) continue;
    const across = (i % 4 === 0 || i % 4 === 2 ? 0 : (upright ? w : h) - WALL) + 0.5;
    if (upright) g.rect(across, d, WALL - 1, long);
    else g.rect(d, across, long, WALL - 1);
    g.fill({ color: hardware.grime, alpha: 0.4 });
  }
}

/** Hulls and frames in Eclipse: down to a bit over half as bright, and bluer. */
export function nightTint(n: number): number {
  const c = Math.round(255 - 115 * n);
  return (c << 16) | (Math.min(255, c + 6) << 8) | Math.min(255, c + 18);
}

/** The hull's outline, `inset` in from its edge. */
function outline<P extends Graphics | CanvasRenderingContext2D>(g: P, look: ModuleLook, w: number, h: number, i: number, [dx, dy]: readonly [number, number] = [0, 0]): P {
  if (look.silhouette === "rim") {
    // Edge-on, the ring's rim curves away at either end.
    const bow = 5;
    g.moveTo(dx + i, dy + bow + i);
    g.quadraticCurveTo(dx + w / 2, dy - bow + i, dx + w - i, dy + bow + i);
    g.lineTo(dx + w - i, dy + h - bow - i);
    g.quadraticCurveTo(dx + w / 2, dy + h + bow - i, dx + i, dy + h - bow - i);
    g.closePath();
  } else {
    const radius = look.silhouette === "expandable" ? 13 : 7;
    g.roundRect(dx + i, dy + i, w - 2 * i, h - 2 * i, Math.max(2, radius - i));
  }
  return g;
}

/** The floor inside the walls: all of it but the strip under the wall whose face shows, on the `up` side. */
function floor(g: Graphics, look: ModuleLook, w: number, h: number, up: Side): Graphics {
  const [l, t] = [WALL + (up === "west" ? WALL_FACE : 0), WALL + (up === "north" ? WALL_FACE : 0)];
  const [r, b] = [w - WALL - (up === "east" ? WALL_FACE : 0), h - WALL - (up === "south" ? WALL_FACE : 0)];
  if (look.silhouette === "rim") {
    const bow = 5;
    return g.moveTo(l, t + bow).quadraticCurveTo(w / 2, t - bow, r, t + bow).lineTo(r, b - bow).quadraticCurveTo(w / 2, b + bow, l, b - bow).closePath();
  }
  // Square where it meets the wall's face, rounded at the far end.
  const radius = look.silhouette === "expandable" ? 8 : 2;
  const corner = (side: Side, other: Side) => (up === side || up === other ? 0 : radius);
  const [nw, ne, se, sw] = [corner("north", "west"), corner("north", "east"), corner("south", "east"), corner("south", "west")];
  g.moveTo(l + nw, t).lineTo(r - ne, t).quadraticCurveTo(r, t, r, t + ne).lineTo(r, b - se).quadraticCurveTo(r, b, r - se, b);
  return g.lineTo(l + sw, b).quadraticCurveTo(l, b, l, b - sw).lineTo(l, t + nw).quadraticCurveTo(l, t, l + nw, t).closePath();
}

/** The shadow the top and left walls throw on the floor, as seen on screen. */
function shade(g: Graphics, look: ModuleLook, w: number, h: number, rotation: number): void {
  if (look.silhouette !== "hull") return;
  const left: Side = (["west", "south", "east", "north"] as const)[rotation / 90]!;
  const strip = (side: Side, from: number, depth: number) => {
    if (side === "north") g.rect(WALL, WALL + from, w - 2 * WALL, depth);
    else if (side === "south") g.rect(WALL, h - WALL - from - depth, w - 2 * WALL, depth);
    else if (side === "west") g.rect(WALL + from, WALL, depth, h - 2 * WALL);
    else g.rect(w - WALL - from - depth, WALL, depth, h - 2 * WALL);
    g.fill({ color: hardware.ink, alpha: 0.16 });
  };
  strip(upSide(rotation), WALL_FACE, 2.5);
  strip(left, 0, 3);
}

/** Fine enough for the closest zoom (2) on a screen of two pixels to one. */
const LIGHT_DETAIL = 4;
const lights = new Map<string, Texture>();

/**
 * The light on a room's deck, pooling in the middle: one picture for each kind
 * of module, drawn once. As shapes laid over each other it was drawn 11 times
 * over in every room, every frame, and slowed the zoomed-in view (#307).
 */
function roomLight(type: ModuleTypeId, look: ModuleLook, w: number, h: number, near: boolean): Texture {
  const key = `${type}:${near}`;
  const made = lights.get(key);
  if (made) return made;
  const canvas = document.createElement("canvas");
  canvas.width = w * LIGHT_DETAIL;
  canvas.height = h * LIGHT_DETAIL;
  const c = canvas.getContext("2d")!;
  c.scale(LIGHT_DETAIL, LIGHT_DETAIL);
  // Each room glows in its own colour, warmed by its lamps (#329).
  const colour = blend(look.colours.room ?? hardware.roomPlain, hardware.roomLight, 0.4);
  c.fillStyle = `#${colour.toString(16).padStart(6, "0")}`;
  const lay = (inset: number, alpha: number): void => {
    c.beginPath();
    c.globalAlpha = alpha;
    outline(c, look, w, h, inset).fill();
  };
  lay(WALL, 0.25);
  // A few steps are smooth enough from further out.
  const pools = near ? 24 : 4;
  for (let i = 1; i <= pools; i++) lay(WALL + (i * (Math.min(w, h) / 2 - WALL - 3)) / pools, 0.75 / pools);
  const texture = Texture.from(canvas);
  // It's shrunk at most zooms: mipmaps keep its edges clean.
  texture.source.autoGenerateMipmaps = true;
  texture.source.style.mipmapFilter = "linear";
  texture.source.updateMipmaps();
  lights.set(key, texture);
  return texture;
}

/** A module's roof, seen from far out: a wide band in its room's colour down the middle of it (#339), for its badge to sit on. */
function drawRoof(g: Graphics, look: ModuleLook, w: number, h: number, rotation: number): void {
  // Along it; or across the screen, for a square one.
  const down = h > w || (h === w && rotation % 180 !== 0);
  const wide = Math.min(w, h) * 0.5;
  const room = look.colours.room ?? hardware.roomPlain;
  if (down) g.rect((w - wide) / 2, 1, wide, h - 2);
  else g.rect(1, (h - wide) / 2, w - 2, wide);
  g.fill(room);
  for (const side of [-1, 1]) {
    const at = (down ? w : h) / 2 + (side * wide) / 2;
    if (down) g.moveTo(at, 1).lineTo(at, h - 1);
    else g.moveTo(1, at).lineTo(w - 1, at);
  }
  g.stroke({ width: 1.2, color: hardware.ink, alpha: 0.6 });
}

/** Unpressurised modules, from outside: open truss, or a frame of computers (their screens in `lit`). */
function drawFrame(g: Graphics, lit: Graphics, look: ModuleLook, w: number, h: number): void {
  const { hull, trim, glow } = look.colours;
  if (look.silhouette === "lattice") {
    // Whole bays end to end, each braced corner to corner, so a cross member meets the side ports and both ends are closed.
    const bays = Math.max(2, Math.round(h / w / 2) * 2);
    const bay = h / bays;
    const [l, r] = [2, w - 2];
    // Everything has a dark edge: the frame first, a little wider, in ink.
    for (const x of [l, r]) g.moveTo(x, 0).lineTo(x, h);
    g.stroke({ width: 5, color: hardware.ink });
    for (let i = 0; i < bays; i++) g.moveTo(l, i * bay).lineTo(r, (i + 1) * bay).moveTo(r, i * bay).lineTo(l, (i + 1) * bay);
    for (let i = 1; i < bays; i++) g.moveTo(l, i * bay).lineTo(r, i * bay);
    g.stroke({ width: 3.4, color: hardware.ink });
    for (let i = 0; i < bays; i++) g.moveTo(l, i * bay).lineTo(r, (i + 1) * bay).moveTo(r, i * bay).lineTo(l, (i + 1) * bay);
    g.stroke({ width: 1.5, color: hull });
    for (let i = 1; i < bays; i++) g.moveTo(l, i * bay).lineTo(r, i * bay);
    g.stroke({ width: 1.8, color: hull });
    for (const x of [l, r]) g.moveTo(x, 0).lineTo(x, h);
    g.stroke({ width: 3, color: hull });
    // The end frames its neighbours join.
    for (const y of [0, h - 4]) g.rect(0, y, w, 4).fill(hull).stroke({ width: 1, color: hardware.ink });
    // Nodes where the members meet, and a plate at each side port.
    for (let i = 1; i < bays; i++) for (const x of [l, r]) g.circle(x, i * bay, 2.4);
    g.fill(trim);
    for (const x of [0, w - 5]) g.rect(x, h / 2 - 9, 5, 18).fill(hull).stroke({ width: 1, color: hardware.ink });
    return;
  }
  g.roundRect(0, 0, w, h, 3).fill(hull).stroke(OUTLINE);
  // A closed cabinet: computers in a row, raised off it, each with a column of lit screens.
  g.roundRect(3, 3, w - 6, h - 6, 2).stroke({ width: 0.8, color: trim, alpha: 0.5 });
  const units = Math.max(1, Math.floor((h - 10) / 18));
  const pitch = (h - 10) / units;
  for (let i = 0; i < units; i++) {
    const y = 5 + i * pitch + 1;
    g.roundRect(6, y, w - 12, pitch - 2, 2).fill(hardware.rackFace).stroke({ width: 1, color: hardware.ink });
    for (let k = 0; k < 4; k++) lit.roundRect(9 + k * ((w - 16) / 4), y + 3, (w - 16) / 4 - 2, pitch - 8, 0.8).fill(k % 2 === i % 2 ? (glow ?? hardware.windowLight) : hardware.rackLight);
  }
}

type Port = { side: string; along: number };

/** What's on the walls and deck under the fittings: windows, pipes, rails, rings and hatches. `lit` gets the windows as they glow in Eclipse (#273). */
function drawDetails(g: Graphics, look: ModuleLook, ports: Port[], w: number, h: number, lit?: Graphics): void {
  const clear = (side: string, d: number, half: number) => !ports.some((p) => p.side === side && Math.abs(p.along - d) < DOOR + half);
  for (const detail of look.details) {
    if (detail === "windows") {
      // Along both long walls, clear of the doorways.
      const panes: [number, number, number, number][] = [];
      const pane = (...at: [number, number, number, number]) => {
        panes.push(at);
        g.rect(...at);
      };
      for (let d = 19; d < Math.max(w, h) - 12; d += 24) {
        if (h > w) for (const [side, x] of [["west", 0.5], ["east", w - WALL + 0.5]] as const) clear(side, d, 5) && pane(x, d - 4.5, WALL - 1, 9);
        // A ring's rim bows out towards its middle.
        else {
          const bow = (1 - (2 * d / w - 1) ** 2) * 5;
          for (const [side, y] of [["north", 5.5 - bow], ["south", h - 8.5 + bow]] as const) clear(side, d, 5) && pane(d - 4.5, y, 9, WALL - 1);
        }
      }
      g.fill(hardware.glass).stroke({ width: 0.8, color: hardware.ink });
      if (lit) for (const [x, y, ww, wh] of panes) {
        // The light spills a little way out into space.
        for (const spill of [3.5, 2]) lit.roundRect(x - spill, y - spill, ww + spill * 2, wh + spill * 2, spill).fill({ color: hardware.windowLight, alpha: 0.12 });
        lit.rect(x, y, ww, wh).fill(hardware.windowLight);
      }
    } else if (detail === "pipes") {
      // Along the tanks' wall.
      for (const width of [3.4, 1.8]) g.moveTo(WALL + 5.5, 12).lineTo(WALL + 5.5, h - 9).stroke({ width, color: width > 2 ? hardware.ink : hardware.grey, cap: "round" });
    } else if (detail === "handrails") {
      for (const x of [WALL + 3, w - WALL - 3]) rail(g, x, 11, x, h - 9);
    } else if (detail === "docking-adapters") {
      // An inner ring at each docking port, where a spacecraft's hatch opens.
      for (const p of MARKED_SIDES) if (ports.some((q) => q.side === p.side)) g.arc(p.x * w, p.y * h, 7, p.from, p.from + Math.PI).stroke({ width: 1.5, color: hardware.grey, alpha: 0.8 });
    } else if (detail === "outer-hatch") {
      // The way out to space, in the wall with no doorway.
      g.roundRect(w - WALL - 1.5, h / 2 - 9, WALL + 3, 18, 1.5).fill(hardware.grey).stroke({ width: 1, color: hardware.ink });
      g.roundRect(w - WALL + 0.5, h / 2 - 5.5, WALL - 1.5, 11, 1).fill(hardware.glass);
    }
  }
}

/** The side walls' middles, and where an arc round each starts so that it curves into the room. */
const MARKED_SIDES = [
  { side: "west", x: 0, y: 0.5, from: -Math.PI / 2 },
  { side: "east", x: 1, y: 0.5, from: Math.PI / 2 },
];
