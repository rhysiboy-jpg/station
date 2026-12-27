// People, drawn (#336, #337, #384): adults with true-to-life proportions and no
// faces. Each is put together from pieces, jointed at the shoulder, elbow, hip
// and knee, and bent into their pose (crewPose.ts): upright round their middle,
// about 106 units head to toe, then turned and scaled to their place. A piece is
// drawn once and shared by everyone who has it, so moving someone draws nothing.
import { Container, Graphics, GraphicsContext } from "pixi.js";
import { type Point } from "./geometry";
import type { CrewFigure } from "./crewLook";
import type { CrewBody } from "./crewMotion";
import type { Limb } from "./crewPose";
import { hardware } from "./palette";
import { picture } from "./pictures";

const INK = hardware.ink;
/** How tall a figure is drawn, and how wide its dark edges are, in its own units. */
const TALL = 106;
const LINE = 3.2;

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

/** Chest to hips, `k` times as wide as in ordinary clothes. */
function torso(g: GraphicsContext, colour: number, k = 1): void {
  g.moveTo(-12 * k, -24).quadraticCurveTo(0, -29, 12 * k, -24).quadraticCurveTo(15 * k, -20, 13 * k, -8).lineTo(10.5 * k, 12).quadraticCurveTo(0, 15, -10.5 * k, 12).lineTo(-13 * k, -8).quadraticCurveTo(-15 * k, -20, -12 * k, -24).closePath();
  g.fill(colour).stroke({ width: LINE, color: INK, join: "bevel" });
  // The side away from the light.
  g.poly([5 * k, -24.5, 11.5 * k, -22.5, 12.5 * k, -8, 10 * k, 11, 5 * k, 12]).fill({ color: INK, alpha: 0.14 });
}

/** What each figure wears. Visitors have no patch. */
const WEAR: Record<CrewFigure["wears"], { top: number; legs: number; patch?: number }> = {
  general: { top: hardware.crewClothes, legs: hardware.crewTrousers, patch: hardware.patchGeneral },
  scientist: { top: hardware.crewClothes, legs: hardware.crewTrousers, patch: hardware.patchScientist },
  engineer: { top: hardware.crewClothes, legs: hardware.crewTrousers, patch: hardware.patchEngineer },
  civilian: { top: hardware.civilian, legs: hardware.civilianTrousers },
};

/** A role's patch: a disc before roles run, a flask for a scientist, a diamond for an engineer. */
function patchOn(g: GraphicsContext, wears: CrewFigure["wears"], colour: number): void {
  const [x, y] = [-4.5, -12.5];
  if (wears === "scientist") g.poly([x - 2.2, y - 7, x + 2.2, y - 7, x + 2.2, y - 2, x + 6.5, y + 6, x - 6.5, y + 6, x - 2.2, y - 2]);
  else if (wears === "engineer") g.poly([x, y - 7.5, x + 6.5, y, x, y + 7.5, x - 6.5, y]);
  else g.circle(x, y, 5.5);
  g.fill(colour).stroke({ width: 2, color: INK, join: "bevel" });
}

/** How long each piece of a limb is drawn. In a pose it's as long as the pose has it, since a limb seen from above is as short as it points away. */
const LONG = { upper: 15, fore: 13.5, thigh: 19, shin: 19.5 } as const;

/** Someone's chest, with their role's patch. */
function chest(g: GraphicsContext, wears: CrewFigure["wears"]): void {
  const { top, patch } = WEAR[wears];
  torso(g, top);
  g.rect(-10.6, 8.5, 21.2, 3.4).fill(INK);
  if (patch !== undefined) patchOn(g, wears, patch);
}

/** Someone's neck, head and hair. */
function head(g: GraphicsContext, look: CrewFigure["look"]): void {
  const skin = hardware.skins[look.skin]!;
  const hair = hardware.hairs[look.hair]!;
  // Hair tied up behind, for one style.
  if (look.style === 2) g.ellipse(0, -46, 6, 5).fill(hair).stroke({ width: LINE, color: INK });
  taper(g, [[0, -27], [0, -32]], [6.5, 6.5], skin);
  g.ellipse(0, -35.5, 7.8, 9.2).fill(skin).stroke({ width: LINE, color: INK });
  if (look.style === 1) g.moveTo(-10, -28).bezierCurveTo(-11.5, -51, 11.5, -51, 10, -28).quadraticCurveTo(7.4, -30, 7, -36).quadraticCurveTo(0, -39, -5, -40.5).quadraticCurveTo(-7, -35, -7, -29);
  else g.moveTo(-8.8, -34).bezierCurveTo(-10, -49.5, 10, -49.5, 8.8, -34).quadraticCurveTo(6.8, -39, 3, -39.6).quadraticCurveTo(-4, -39, -6.6, -39.4).quadraticCurveTo(-7.4, -37, -8.8, -34);
  g.closePath().fill(hair).stroke({ width: 2, color: INK, join: "bevel" });
}

/** A spacesuit's pack, behind the arms and legs. */
const pack = (g: GraphicsContext): void => void g.roundRect(-16, -33, 32, 45, 5).fill(hardware.grey).stroke({ width: LINE, color: INK });

/** A spacesuit's chest, with a control box on it, and a helmet with a gold visor. */
function suitFront(g: GraphicsContext): void {
  const white = hardware.spacesuit;
  torso(g, white, 1.22);
  g.roundRect(-9.5, -15, 19, 13, 2.5).fill(hardware.grey).stroke({ width: 2, color: INK });
  g.rect(-6.5, -11.5, 6, 2.6).rect(-6.5, -7.5, 6, 2.6).circle(4.5, -8.5, 2.8).fill(INK);
  g.circle(0, -35.5, 12.2).fill(white).stroke({ width: LINE, color: INK });
  g.ellipse(0, -34.6, 9.2, 8.2).fill(hardware.visor).stroke({ width: 2, color: INK });
  g.ellipse(-3, -37.4, 3.4, 2.2).fill({ color: hardware.badge, alpha: 0.75 });
}

/** The pieces of a limb: the one by the body, and the one that ends in a hand or a foot. */
type Part = keyof typeof LONG;
function limbPiece(g: GraphicsContext, part: Part, { wears, look, outside, striped }: Dressed): void {
  const long = LONG[part];
  const white = hardware.spacesuit;
  if (outside) {
    // Bulky limbs, and red stripes on one of each pair.
    if (part === "upper") piece(g, long, 13.5, 12, white, true);
    else if (part === "thigh") piece(g, long, 16, 14, white, true);
    else if (part === "fore") {
      piece(g, long, 12, 10, white, false);
      taper(g, [[0, long], [0, long + 3]], [9, 8.5], hardware.grey);
    } else {
      taper(g, [[0, long], [0, long + 5]], [12, 11], hardware.grey);
      piece(g, long, 14, 12, white, true);
    }
    if (striped && part === "upper") g.rect(-6.25, long / 2 - 3, 12.5, 6).fill(hardware.suitStripe);
    if (striped && part === "thigh") g.rect(-7.25, long * 0.6 - 3, 14.5, 6).fill(hardware.suitStripe);
    return;
  }
  const { top, legs } = WEAR[wears];
  const skin = hardware.skins[look.skin]!;
  if (part === "upper") {
    piece(g, long, 7.5, 6.4, skin, true);
    // A short sleeve.
    taper(g, [[0, 0], [0, long * 0.75]], [9.8, 8.8], top);
  } else if (part === "thigh") piece(g, long, 12, 9.5, legs, true);
  else if (part === "fore") {
    piece(g, long, 6.4, 5.4, skin, false);
    g.circle(0, long, 3.9).fill(skin);
  } else {
    taper(g, [[0, long], [0, long + 6]], [7.5, 7], hardware.blanket);
    piece(g, long, 9.5, 7.5, legs, true);
  }
}

/** What someone's pieces depend on. */
type Dressed = Pick<CrewBody, "wears" | "look" | "outside" | "striped">;
/** A piece as a picture, kept for everyone who has one like it. */
const pictured = (key: string, draw: (g: GraphicsContext) => void): Container =>
  picture(`crew:${key}`, 0.6, () => {
    const g = new GraphicsContext();
    draw(g);
    return new Graphics(g);
  });
function limbPicture(part: Part, d: Dressed): Container {
  const clothes = d.wears === "civilian" ? "civilian" : "crew";
  const key = d.outside ? `suit:${d.striped === true && (part === "upper" || part === "thigh")}` : part === "fore" ? d.look.skin : part === "upper" ? `${clothes}:${d.look.skin}` : clothes;
  return pictured(`${part}:${key}`, (g) => limbPiece(g, part, d));
}

/** A soft shadow under someone, their own length. */
const shadowContext = new GraphicsContext().ellipse(0, 3, 15, 46).fill({ color: INK, alpha: 0.26 });

/** Someone's pieces, jointed: set to a pose without drawing anything again. */
/** A sleeping bag done up round someone, from the chest down. */
function bag(g: GraphicsContext): void {
  g.roundRect(-25, -12, 50, 74, 17).fill(hardware.bunk).stroke({ width: 3.5, color: INK });
  for (const y of [14, 40]) g.moveTo(-25, y).lineTo(25, y).stroke({ width: 5, color: hardware.cloth });
}

interface Puppet {
  /** The bag they're in, once they've slept in one. */
  bag?: Container;
  key: string;
  shadow: Container;
  g: Container;
  arms: { upper: Container; fore: Container }[];
  legs: { thigh: Container; shin: Container }[];
  /** Turned at the neck. A helmet isn't. */
  head?: Container;
}

const keyOf = ({ outside, striped, wears, look: { skin, hair, style } }: Dressed): string => (outside ? `suit:${striped === true}` : `${wears}:${skin}:${hair}:${style}`);

/** Where a head turns. */
const NECK = -28;

function puppet(d: Dressed): Puppet {
  const g = new Container();
  const legs = [0, 1].map(() => ({ shin: limbPicture("shin", d), thigh: limbPicture("thigh", d) }));
  const arms = [0, 1].map(() => ({ fore: limbPicture("fore", d), upper: limbPicture("upper", d) }));
  if (d.outside) g.addChild(pictured("pack", pack));
  for (const { shin, thigh } of legs) g.addChild(shin, thigh);
  for (const { fore, upper } of arms) g.addChild(fore, upper);
  let top: Container | undefined;
  if (d.outside) g.addChild(pictured("suit", suitFront));
  else {
    const { skin, hair, style } = d.look;
    top = pictured(`head:${skin}:${hair}:${style}`, (c) => head(c, d.look));
    top.pivot.set(0, NECK);
    top.position.set(0, NECK);
    g.addChild(pictured(`chest:${d.wears}`, (c) => chest(c, d.wears)), top);
  }
  return { key: keyOf(d), shadow: new Graphics(shadowContext), g, arms, legs, ...(top ? { head: top } : {}) };
}

/** Lays a piece from one joint to the next. */
function lay(p: Container, a: Pt, b: Pt, long: number, wide: number): void {
  const [dx, dy] = [(b[0] - a[0]) * wide, b[1] - a[1]];
  p.position.set(a[0] * wide, a[1]);
  p.rotation = Math.atan2(-dx, dy);
  p.scale.y = Math.hypot(dx, dy) / long;
}
/** How much further apart a suit holds its arms and legs. */
const BULKY = 1.22;

function bend({ arms, legs, head }: Puppet, { pose, outside }: CrewBody): void {
  if (head) head.rotation = pose.head;
  const wide = outside ? BULKY : 1;
  const lie = (near: Container, end: Container, [a, b, c]: Limb, long: readonly [number, number]): void => {
    lay(near, a, b, long[0], wide);
    lay(end, b, c, long[1], wide);
  };
  for (const i of [0, 1] as const) {
    lie(arms[i]!.upper, arms[i]!.fore, pose.arms[i], [LONG.upper, LONG.fore]);
    lie(legs[i]!.thigh, legs[i]!.shin, pose.legs[i], [LONG.thigh, LONG.shin]);
  }
}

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
      p.g.scale.set(b.look.flip ? -scale : scale, scale);
      p.g.position.set(x, y);
      p.shadow.rotation = p.g.rotation = b.heading + Math.PI / 2;
      p.shadow.alpha = p.g.alpha = b.alpha;
      bend(p, b);
      if (b.tucked && !p.bag) p.g.addChild((p.bag = pictured("bag", bag)));
      if (p.bag) p.bag.alpha = b.tucked ?? 0;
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
