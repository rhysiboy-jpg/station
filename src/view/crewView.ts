// People, drawn (#336, #337, #384, #395): adults with true-to-life proportions
// and no faces, seen from whichever side is towards us. Each is put together from
// pieces, jointed at the shoulder, elbow, hip and knee, and bent into their pose
// (crewPose.ts): upright round their middle, about 106 units head to toe, then
// turned and scaled to their place. All the pieces of a look, from every side,
// are drawn once in one picture and shared by everyone who has it, so moving
// someone draws nothing.
import { Container, Graphics, GraphicsContext, Rectangle, Sprite } from "pixi.js";
import { type Point } from "./geometry";
import type { CrewFigure } from "./crewLook";
import type { CrewBody } from "./crewMotion";
import { LONG, seen, type Joint, type Piece } from "./crewPose";
import { hardware } from "./palette";
import { picture, sheet, type Cut } from "./pictures";

const INK = hardware.ink;
/** How tall a figure is drawn, and how wide its dark edges are, in its own units. */
const TALL = 106;
const LINE = 3.2;
const TURN = Math.PI * 2;
/** How many sides a body and a head are drawn from. */
const SIDES = 24;
/** How much further apart a suit holds its arms and legs. */
const BULKY = 1.22;

type Pt = readonly [number, number];

/**
 * A piece of a limb, from its joint at (0, 0) straight down to the next: a dark
 * edge and a round end. Where it bends (`bends`), its own colour covers the edge
 * of the piece below, so an elbow or a knee shows no line across it.
 */
function piece(g: GraphicsContext, long: number, wide: number, narrow: number, colour: number, bends: boolean): void {
  const [r, q] = [wide / 2, narrow / 2];
  const sides = (edge: number) => [-r - edge, 0, r + edge, 0, q + edge, long, -q - edge, long];
  g.circle(0, 0, r + LINE).poly(sides(LINE));
  if (!bends) g.circle(0, long, q + LINE);
  g.fill(INK).circle(0, 0, r).poly(sides(0)).circle(0, long, q).fill(colour);
}

/** A limb tapering through its joints, with a dark edge. */
function taper(g: GraphicsContext, points: readonly Pt[], widths: readonly number[], colour: number): void {
  for (const [edge, fill] of [[LINE, INK], [0, colour]] as const) {
    points.forEach(([x, y], i) => {
      const r = widths[i]! / 2 + edge;
      g.circle(x, y, r).fill(fill);
      const next = points[i + 1];
      if (!next) return;
      const q = widths[i + 1]! / 2 + edge;
      const long = Math.hypot(next[0] - x, next[1] - y) || 1;
      const [nx, ny] = [-(next[1] - y) / long, (next[0] - x) / long];
      g.poly([x + nx * r, y + ny * r, next[0] + nx * q, next[1] + ny * q, next[0] - nx * q, next[1] - ny * q, x - nx * r, y - ny * r]).fill(fill);
    });
  }
}

/** What each figure wears. Visitors have no patch. */
const WEAR: Record<CrewFigure["wears"], { top: number; legs: number; patch?: number }> = {
  general: { top: hardware.crewClothes, legs: hardware.crewTrousers, patch: hardware.patchGeneral },
  scientist: { top: hardware.crewClothes, legs: hardware.crewTrousers, patch: hardware.patchScientist },
  engineer: { top: hardware.crewClothes, legs: hardware.crewTrousers, patch: hardware.patchEngineer },
  civilian: { top: hardware.civilian, legs: hardware.civilianTrousers },
};

/** What someone's pieces depend on. */
type Dressed = Pick<CrewBody, "wears" | "look" | "outside" | "striped">;

// ---------- limbs, as long as they look: one pointing at us is short, and still round

type Part = keyof typeof LONG;
/** How much of its length a piece is drawn with, for the nearest to be stretched a little to fit. */
const SHORTENED = [0, 0.2, 0.4, 0.6, 0.8, 1] as const;

function limbPiece(g: GraphicsContext, part: Part, shown: number, { wears, look, outside, striped }: Dressed): void {
  const long = LONG[part] * shown;
  if (outside) {
    // Bulky limbs, and red stripes on one of each pair.
    const white = hardware.spacesuit;
    if (part === "upper") piece(g, long, 13.5, 12, white, true);
    else if (part === "thigh") piece(g, long, 16, 14, white, true);
    else if (part === "shin") piece(g, long, 14, 12, white, true);
    else if (part === "foot") piece(g, long, 12, 11, hardware.grey, false);
    else {
      piece(g, long, 12, 10, white, false);
      taper(g, [[0, long], [0, long + 3 * shown]], [9, 8.5], hardware.grey);
    }
    if (striped && shown > 0.3 && part === "upper") g.rect(-6.25, long / 2 - 3 * shown, 12.5, 6 * shown).fill(hardware.suitStripe);
    if (striped && shown > 0.3 && part === "thigh") g.rect(-7.25, long * 0.6 - 3 * shown, 14.5, 6 * shown).fill(hardware.suitStripe);
    return;
  }
  const { top, legs } = WEAR[wears];
  const skin = hardware.skins[look.skin]!;
  if (part === "upper") {
    piece(g, long, 7.5, 6.4, skin, true);
    // A short sleeve.
    taper(g, [[0, 0], [0, long * 0.75]], [9.8, 8.8], top);
  } else if (part === "thigh") piece(g, long, 12, 9.6, legs, true);
  else if (part === "shin") piece(g, long, 9.6, 7.5, legs, true);
  else if (part === "foot") piece(g, long, 7.4, 6.6, hardware.blanket, false);
  else {
    piece(g, long, 6.5, 5.4, skin, false);
    g.circle(0, long, 3.9).fill(skin);
  }
}

// ---------- bodies and heads, from every side

type Solid = readonly [x: number, y: number, z: number];
/** The outline round some points. */
function outline(points: readonly Pt[]): number[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: readonly Pt[]): Pt[] => {
    const h: Pt[] = [];
    for (const q of list) {
      for (let a = h.at(-2), b = h.at(-1); a && b && (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) <= 0; a = h.at(-2), b = h.at(-1)) h.pop();
      h.push(q);
    }
    return h.slice(0, -1);
  };
  return [...half(p), ...half([...p].reverse())].flat();
}
/** How things on someone look with this side of them towards us: 0 their chest, half a turn their back. */
const facing = (side: number) => ([x, y, z]: Solid): Joint => [x * Math.cos(side) + z * Math.sin(side), y, z * Math.cos(side) - x * Math.sin(side)];
const round = (n: number, at: (angle: number) => Solid): Solid[] => Array.from({ length: n }, (_, i) => at((i * TURN) / n));
const flat = ([x, y]: Joint): Pt => [x, y];

/** Chest to hips: how wide and how deep at each height. */
const TRUNK = [[-27, 6, 4.5], [-24, 12, 6.6], [-19, 13.6, 7.8], [-8, 13, 8], [4, 11.2, 7], [12, 10.8, 7.2], [14, 8, 5.5]] as const;
const ring = ([y, a, b]: readonly [number, number, number], k = 1) => round(20, (t) => [Math.cos(t) * a * k, y, Math.sin(t) * b * k]);

function trunk(g: GraphicsContext, side: number, colour: number, k = 1): void {
  const shape = outline(TRUNK.flatMap((r) => ring(r, k)).map(facing(side)).map(flat));
  g.poly(shape).fill(colour);
  // The side away from the light.
  const wide = Math.max(...ring(TRUNK[3], k).map((p) => facing(side)(p)[0]));
  const shade = TRUNK.slice(1, 6).map((r) => [Math.max(...ring(r, k).map((p) => facing(side)(p)[0])), r[0]] as Pt);
  g.poly([wide * 0.42, -24.5, ...shade.flat(), wide * 0.42, 12]).fill({ color: INK, alpha: 0.14 });
}
const trunkEdge = (g: GraphicsContext, side: number, k = 1): void => void g.poly(outline(TRUNK.flatMap((r) => ring(r, k)).map(facing(side)).map(flat))).stroke({ width: LINE, color: INK, join: "round" });

/** A role's patch, on their chest and between their shoulders: a disc before roles run, a flask for a scientist, a diamond for an engineer. As narrow as it's turned from us. */
function patchOn(g: GraphicsContext, wears: CrewFigure["wears"], colour: number, side: number): void {
  const back = Math.cos(side) < -0.2;
  const [x, y] = facing(side)(back ? [0, -8, -7.8] : [-4.6, -12.5, 7.4]);
  const n = back ? -Math.cos(side) : Math.min(1, Math.cos(side) + 0.35 * Math.sin(side));
  if (n < 0.25) return;
  if (wears === "scientist") g.poly([[-2.2, -7], [2.2, -7], [2.2, -2], [6.5, 6], [-6.5, 6], [-2.2, -2]].flatMap(([a, b]) => [x + a! * n, y + b!]));
  else if (wears === "engineer") g.poly([x, y - 7.5, x + 6.5 * n, y, x, y + 7.5, x - 6.5 * n, y]);
  else g.ellipse(x, y, 5.5 * n, 5.5);
  g.fill(colour).stroke({ width: 2, color: INK, join: "bevel" });
}

/** Someone's chest, side or back, with their role's patch. */
function chest(g: GraphicsContext, wears: CrewFigure["wears"], side: number): void {
  const { top, patch } = WEAR[wears];
  trunk(g, side, top);
  // A yoke across the shoulders tells a back from a chest.
  const back = facing(side);
  if (Math.cos(side) < 0.2) g.poly(outline([[-27, 6, 4.5], [-24, 12, 6.6], [-17.5, 13.7, 7.8]].flatMap(([y, a, b]) => Array.from({ length: 11 }, (_, i): Solid => [Math.cos((i * Math.PI) / 10) * a!, y!, -Math.sin((i * Math.PI) / 10) * b!])).map(back).map(flat))).fill({ color: WEAR[wears].legs, alpha: 0.55 });
  const belt = Math.max(...ring([10, 10.9, 7.1]).map((p) => back(p)[0]));
  g.rect(-belt, 8.5, belt * 2, 3.4).fill(INK);
  if (patch !== undefined) patchOn(g, wears, patch, side);
  trunkEdge(g, side);
}

/** Everything on a ball within so far of one way out of it, that's on our side. */
function capOn(side: number, middle: Solid, radii: Solid, way: Solid, reach: number): Pt[] {
  const see = facing(side);
  const across: Solid = [1, 0, 0];
  const up: Solid = [0, way[2], -way[1]];
  const cap: Pt[] = [];
  for (let i = 0; i <= 8; i++)
    for (const [x, y] of round(28, (t) => [Math.cos(t), Math.sin(t), 0])) {
      const a = (reach * i) / 8;
      const d = [0, 1, 2].map((k) => way[k]! * Math.cos(a) + (across[k]! * x + up[k]! * y) * Math.sin(a));
      const [px, py, pz] = see([middle[0] + d[0]! * radii[0], middle[1] + d[1]! * radii[1], middle[2] + d[2]! * radii[2]]);
      if (pz - see(middle)[2] > -0.3) cap.push([px, py]);
    }
  return cap;
}

const SKULL: Solid = [0, -36.5, 0.8];
/** Someone's neck, head and hair. Their face is left blank. */
function head(g: GraphicsContext, look: CrewFigure["look"], side: number): void {
  const skin = hardware.skins[look.skin]!;
  const hair = hardware.hairs[look.hair]!;
  const see = facing(side);
  const [x, y] = see(SKULL);
  const wide = Math.hypot(7.8 * Math.cos(side), 8.8 * Math.sin(side));
  // Hair tied up behind, for one style.
  const [bx, by, bz] = see([0, -40.6, -10.2]);
  const bun = () => g.circle(bx, by, 5).fill(hair).stroke({ width: LINE, color: INK });
  if (look.style === 2 && bz < 0) bun();
  taper(g, [[0, -26], [see([0, 0, 0.5])[0], -32]], [6.8, 6.8], skin);
  g.ellipse(x, y, wide, 9.2).fill(hair).stroke({ width: LINE, color: INK });
  const face = capOn(side, SKULL, [7.8, 9.2, 8.8], [0, 0.498, 0.867], look.style === 1 ? 1 : 1.18);
  if (face.length > 6) g.poly(outline(face)).fill(skin).stroke({ width: 1.6, color: INK, join: "round" }).ellipse(x, y, wide, 9.2).stroke({ width: LINE, color: INK });
  if (look.style === 2 && bz >= 0) bun();
}

/** A box on someone, by its corners. */
const boxOn = (side: number, x: number, top: number, bottom: number, near: number, far: number): number[] => outline([-x, x].flatMap((a) => [top, bottom].flatMap((b) => [near, far].map((c): Solid => [a, b, c]))).map(facing(side)).map(flat));

/** A spacesuit's pack. */
const pack = (g: GraphicsContext, side: number): void => {
  g.poly(boxOn(side, 15.5, -33, 12, -7, -19)).fill(hardware.grey).stroke({ width: LINE, color: INK, join: "round" });
  const n = -Math.cos(side);
  if (n > 0.3) {
    const x = -Math.sin(side) * 19;
    g.rect(x - 10 * n, -27, 20 * n, 14).rect(x - 10 * n, -8, 20 * n, 13).stroke({ width: 2, color: INK });
  }
};

/** A spacesuit's body with a control box on its chest. */
function suit(g: GraphicsContext, side: number): void {
  trunk(g, side, hardware.spacesuit, BULKY);
  trunkEdge(g, side, BULKY);
  const n = Math.cos(side);
  if (n > 0.1) {
    g.poly(boxOn(side, 9, -15, -2, 8, 11)).fill(hardware.grey).stroke({ width: 2, color: INK, join: "round" });
    const x = Math.sin(side) * 11;
    if (n > 0.4) g.rect(x - 6.5 * n, -11.5, 6 * n, 2.6).rect(x - 6.5 * n, -7.5, 6 * n, 2.6).ellipse(x + 4.5 * n, -8.5, 2.8 * n, 2.8).fill(INK);
  }
}

/** And its helmet, with a gold visor. */
function helmet(g: GraphicsContext, side: number): void {
  const middle: Solid = [0, -35.5, 0];
  g.circle(0, -35.5, 12.2).fill(hardware.spacesuit);
  const visor = capOn(side, middle, [12.2, 12.2, 12.2], [0, 0.1, 0.995], 0.86);
  if (visor.length > 6) {
    g.poly(outline(visor)).fill(hardware.visor).stroke({ width: 2, color: INK, join: "round" });
    const [x, y, z] = facing(side)([-4, -39, 11]);
    if (z > 3) g.ellipse(x, y, 3.4 * (z / 11), 2.2).fill({ color: hardware.badge, alpha: 0.75 });
  }
  g.circle(0, -35.5, 12.2).stroke({ width: LINE, color: INK });
}

// ---------- a look, in one picture

/** Every piece of a look: limbs by how much of them shows, and the rest by side. */
interface Pieces {
  limb: Record<Part, Cut[]>;
  sides: Record<"chest" | "head" | "pack", Cut[]>;
}
const PARTS = Object.keys(LONG) as Part[];
/** What's drawn at each side, and how much room it takes. */
const frameOf = (x: number, top: number, bottom: number): Rectangle => new Rectangle(-x, top, 2 * x, bottom - top);

const keyOf = ({ outside, striped, wears, look: { skin, hair, style } }: Dressed): string => (outside ? `suit:${striped === true}` : `${wears}:${skin}:${hair}:${style}`);

const looks = new Map<string, Pieces>();
function piecesOf(d: Dressed): Pieces {
  const key = keyOf(d);
  const known = looks.get(key);
  if (known) return known;
  const drawing = (frame: Rectangle, draw: (g: GraphicsContext) => void) => {
    const g = new GraphicsContext();
    draw(g);
    return { frame, draw: new Graphics(g) };
  };
  const limbs = PARTS.flatMap((part) => SHORTENED.map((shown) => drawing(frameOf(12, -12, LONG[part] * shown + 12), (g) => limbPiece(g, part, shown, d))));
  const sides = (frame: () => Rectangle, draw: (g: GraphicsContext, side: number) => void) => Array.from({ length: SIDES }, (_, i) => drawing(frame(), (g) => draw(g, (i * TURN) / SIDES)));
  const drawn = [
    ...limbs,
    ...sides(() => frameOf(d.outside ? 20 : 16, -31, 18), (g, side) => (d.outside ? suit(g, side) : chest(g, d.wears, side))),
    ...sides(() => (d.outside ? frameOf(15, -51, -20) : frameOf(18, -49, -20)), (g, side) => (d.outside ? helmet(g, side) : head(g, d.look, side))),
    ...(d.outside ? sides(() => frameOf(28, -36, 15), pack) : []),
  ];
  const cuts = sheet(`crew:${key}`, 0.6, drawn);
  const from = (n: number, of: number) => cuts.slice(n, n + of);
  const after = limbs.length;
  const pieces: Pieces = {
    limb: Object.fromEntries(PARTS.map((part, i) => [part, from(i * SHORTENED.length, SHORTENED.length)])) as Pieces["limb"],
    sides: { chest: from(after, SIDES), head: from(after + SIDES, SIDES), pack: from(after + 2 * SIDES, d.outside ? SIDES : 0) },
  };
  looks.set(key, pieces);
  return pieces;
}

/** A soft shadow under someone, their own length. */
const shadowContext = new GraphicsContext().ellipse(0, 3, 15, 46).fill({ color: INK, alpha: 0.26 });

/** A sleeping bag done up round someone, from the chest down. */
const bagContext = new GraphicsContext();
function bag(g: GraphicsContext): void {
  g.roundRect(-25, -12, 50, 74, 17).fill(hardware.bunk).stroke({ width: 3.5, color: INK });
  for (const y of [14, 40]) g.moveTo(-25, y).lineTo(25, y).stroke({ width: 5, color: hardware.cloth });
}

bag(bagContext);

/** Someone's pieces: a sprite for each, the furthest from us first, given another part to show rather than moved. */
interface Puppet {
  key: string;
  pieces: Pieces;
  shadow: Container;
  g: Container;
  sprites: Sprite[];
  /** The bag they're in, once they've slept in one. */
  bag?: Container;
}

function puppet(d: Dressed): Puppet {
  const g = new Container();
  // An arm and a leg are two and three pieces.
  const sprites = Array.from({ length: d.outside ? 13 : 12 }, () => g.addChild(new Sprite()));
  return { key: keyOf(d), pieces: piecesOf(d), shadow: new Graphics(shadowContext), g, sprites };
}

/** Where a head turns. */
const NECK = -28;

function put(sprite: Sprite, { texture, anchor, scale }: Cut, stretch = 1): void {
  sprite.texture = texture;
  sprite.anchor.set(anchor.x, anchor.y);
  sprite.scale.set(scale, scale * stretch);
}
/** Whichever of the drawn sides is nearest this one. */
const nearest = (cuts: readonly Cut[], side: number): Cut => cuts[((Math.round((side / TURN) * SIDES) % SIDES) + SIDES) % SIDES]!;

/** Lays a piece of a limb from one joint to the next. */
function lay(sprite: Sprite, cuts: readonly Cut[], a: Joint, b: Joint, long: number): void {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const far = Math.hypot(dx, dy);
  const i = Math.min(SHORTENED.length - 1, Math.round((far / long) * (SHORTENED.length - 1)));
  // Its round ends count too, so that a short one isn't pulled out of shape.
  put(sprite, cuts[i]!, (far + 8) / (long * SHORTENED[i]! + 8));
  sprite.position.set(a[0], a[1]);
  sprite.rotation = far < 0.01 ? 0 : Math.atan2(-dx, dy);
}

/** Holds someone's pieces as their pose has them. */
function hold(p: Puppet, { pose, outside, tucked }: CrewBody): void {
  const { arms, legs, order } = seen(pose, outside ? BULKY : 1);
  let n = 0;
  for (const part of order) {
    if (part === "pack" && !outside) continue;
    const sprite = p.sprites[n++]!;
    if (part === "chest" || part === "pack" || part === "head") {
      // A helmet doesn't turn, nor nod.
      const side = pose.roll + (part === "head" && !outside ? pose.turn : 0);
      put(sprite, nearest(p.pieces.sides[part], side));
      const nod = part === "head" && !outside ? pose.nod * Math.sin(side) : 0;
      sprite.rotation = nod;
      sprite.position.set(Math.sin(nod) * NECK, NECK - NECK * Math.cos(nod));
      continue;
    }
    const [joint, i] = JOINTS[part];
    const limb = part.startsWith("upper") || part.startsWith("fore") ? arms[i] : legs[i];
    const name = part.slice(0, -1) as Part;
    lay(sprite, p.pieces.limb[name], limb[joint]!, limb[joint + 1]!, LONG[name]);
  }
  if (tucked && !p.bag) p.g.addChild((p.bag = picture("crew:bag", 0.6, () => new Graphics(bagContext))));
  if (p.bag) p.bag.alpha = tucked ?? 0;
}
/** Which of a limb's joints each piece starts at, and which side it's on. */
const JOINTS: Record<Exclude<Piece, "chest" | "head" | "pack">, readonly [number, 0 | 1]> = {
  upper0: [0, 0], fore0: [1, 0], thigh0: [0, 0], shin0: [1, 0], foot0: [2, 0],
  upper1: [0, 1], fore1: [1, 1], thigh1: [0, 1], shin1: [1, 1], foot1: [2, 1],
};

export interface CrewDrawing {
  g: Container;
  /** Shows these people as they are now, but for those wholly off this part of grid space. Says how many are in it. */
  show(bodies: readonly CrewBody[], within?: { left: number; top: number; right: number; bottom: number }): number;
}

/** A layer of people, inside or outside: whoever it's told to show. */
export function drawCrew(): CrewDrawing {
  const g = new Container();
  g.label = "Crew";
  const tethers = new Graphics();
  const shadows = new Container();
  const people = new Container();
  g.addChild(shadows, tethers, people);
  const puppets = new Map<number, Puppet>();
  let tied = false;
  const drop = (id: number): void => {
    const p = puppets.get(id);
    if (!p) return;
    p.shadow.destroy();
    p.g.destroy({ children: true });
    puppets.delete(id);
  };
  const show: CrewDrawing["show"] = (bodies, within) => {
    if (tied) tethers.clear();
    tied = false;
    const gone = new Set(puppets.keys());
    let seen = 0;
    for (const b of bodies) {
      gone.delete(b.id);
      const { x, y, size } = b;
      const away = within !== undefined && (x < within.left - size || x > within.right + size || y < within.top - size || y > within.bottom + size);
      let p = puppets.get(b.id);
      if (away) {
        if (p) p.g.visible = p.shadow.visible = false;
        continue;
      }
      seen++;
      if (p && p.key !== keyOf(b)) {
        drop(b.id);
        p = undefined;
      }
      if (!p) {
        puppets.set(b.id, (p = puppet(b)));
        shadows.addChild(p.shadow);
        people.addChild(p.g);
      }
      p.g.visible = p.shadow.visible = true;
      const scale = size / TALL;
      p.shadow.scale.set(scale);
      p.shadow.position.set(x + 1.5, y + 2.5);
      p.g.scale.set(scale);
      p.g.position.set(x, y);
      p.shadow.rotation = p.g.rotation = b.heading + Math.PI / 2;
      p.shadow.alpha = p.g.alpha = b.alpha;
      hold(p, b);
      if (b.tether) {
        drawTether(tethers, b.tether, b);
        tied = true;
      }
    }
    for (const id of gone) drop(id);
    return seen;
  };
  return { g, show };
}

/** A slack line from a spacewalker to the hull. */
function drawTether(g: Graphics, from: Point, to: Point): void {
  const [mx, my] = [(from.x + to.x) / 2, (from.y + to.y) / 2];
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  for (const [width, color] of [[2, INK], [1, hardware.badge]] as const) g.moveTo(from.x, from.y).quadraticCurveTo(mx - dy * 0.3, my + dx * 0.3, to.x, to.y).stroke({ width, color, cap: "round" });
}
