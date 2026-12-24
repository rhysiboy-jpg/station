// People, drawn (#336, #337): adults with true-to-life proportions and no
// faces, in the relaxed bend a body takes when it floats. Each is drawn upright
// round its middle, about 106 units head to toe, then turned and scaled to its
// place (crewLook.ts). A look is drawn once and shared by everyone who has it.
import { Container, Graphics, GraphicsContext } from "pixi.js";
import { type Point } from "./geometry";
import { driftAt, type CrewFigure } from "./crewLook";
import { hardware } from "./palette";
import { picture } from "./pictures";

const INK = hardware.ink;
/** How tall a figure is drawn, and how wide its dark edges are, in its own units. */
const TALL = 106;
const LINE = 3.2;

type Pt = readonly [number, number];
type Limb = readonly [Pt, Pt, Pt];
/** Two ways to float: arms and legs as shoulder, elbow, hand and hip, knee, foot. */
const POSES: readonly { arms: readonly [Limb, Limb]; legs: readonly [Limb, Limb] }[] = [
  { arms: [[[-11, -20], [-19, -7], [-12, 5]], [[11, -20], [20, -8], [21, 6]]], legs: [[[-5.5, 12], [-10, 31], [-5, 50]], [[5.5, 12], [12, 29], [9, 49]]] },
  { arms: [[[-11, -20], [-20, -9], [-22, 6]], [[11, -20], [19, -7], [11, 4]]], legs: [[[-5.5, 12], [-8, 32], [-10, 51]], [[5.5, 12], [15, 27], [8, 43]]] },
];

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

function person(g: GraphicsContext, f: CrewFigure): void {
  const { top, legs, patch } = WEAR[f.wears];
  const skin = hardware.skins[f.look.skin]!;
  const hair = hardware.hairs[f.look.hair]!;
  const pose = POSES[f.look.pose]!;
  for (const [i, leg] of pose.legs.entries()) {
    const foot = leg[2];
    taper(g, [foot, [foot[0] + (i ? 1 : -1), foot[1] + 6]], [7.5, 7], hardware.blanket);
    taper(g, leg, [12, 9.5, 7.5], legs);
  }
  for (const arm of pose.arms) {
    const [shoulder, elbow, hand] = arm;
    taper(g, arm, [7.5, 6.4, 5.4], skin);
    g.circle(...hand, 3.9).fill(skin);
    taper(g, [shoulder, [shoulder[0] + (elbow[0] - shoulder[0]) * 0.75, shoulder[1] + (elbow[1] - shoulder[1]) * 0.75]], [9.8, 8.8], top);
  }
  torso(g, top);
  g.rect(-10.6, 8.5, 21.2, 3.4).fill(INK);
  if (patch !== undefined) patchOn(g, f.wears, patch);
  // Hair tied up behind, for one style.
  if (f.look.style === 2) g.ellipse(0, -46, 6, 5).fill(hair).stroke({ width: LINE, color: INK });
  taper(g, [[0, -27], [0, -32]], [6.5, 6.5], skin);
  g.ellipse(0, -35.5, 7.8, 9.2).fill(skin).stroke({ width: LINE, color: INK });
  if (f.look.style === 1) g.moveTo(-10, -28).bezierCurveTo(-11.5, -51, 11.5, -51, 10, -28).quadraticCurveTo(7.4, -30, 7, -36).quadraticCurveTo(0, -39, -5, -40.5).quadraticCurveTo(-7, -35, -7, -29);
  else g.moveTo(-8.8, -34).bezierCurveTo(-10, -49.5, 10, -49.5, 8.8, -34).quadraticCurveTo(6.8, -39, 3, -39.6).quadraticCurveTo(-4, -39, -6.6, -39.4).quadraticCurveTo(-7.4, -37, -8.8, -34);
  g.closePath().fill(hair).stroke({ width: 2, color: INK, join: "bevel" });
}

/** A spacesuit: a pack behind, bulky limbs, a control box on the chest and a gold visor. One of each pair has red stripes. */
function suit(g: GraphicsContext, f: CrewFigure): void {
  const white = hardware.spacesuit;
  const pose = POSES[f.look.pose]!;
  const wide = (limb: Limb): Limb => limb.map(([x, y]) => [x * 1.22, y] as const) as unknown as Limb;
  g.roundRect(-16, -33, 32, 45, 5).fill(hardware.grey).stroke({ width: LINE, color: INK });
  for (const [i, leg] of pose.legs.map(wide).entries()) {
    const [hip, knee, foot] = leg;
    taper(g, [foot, [foot[0] + (i ? 1.5 : -1.5), foot[1] + 5]], [12, 11], hardware.grey);
    taper(g, leg, [16, 14, 12], white);
    if (f.striped) stripe(g, [hip[0] * 0.4 + knee[0] * 0.6, hip[1] * 0.4 + knee[1] * 0.6], Math.atan2(knee[1] - hip[1], knee[0] - hip[0]), 14.5);
  }
  for (const arm of pose.arms.map(wide)) {
    const [shoulder, elbow, hand] = arm;
    taper(g, [hand, [hand[0], hand[1] + 3]], [9, 8.5], hardware.grey);
    taper(g, arm, [13.5, 12, 10], white);
    if (f.striped) stripe(g, [(shoulder[0] + elbow[0]) / 2, (shoulder[1] + elbow[1]) / 2], Math.atan2(elbow[1] - shoulder[1], elbow[0] - shoulder[0]), 12.5);
  }
  torso(g, white, 1.22);
  g.roundRect(-9.5, -15, 19, 13, 2.5).fill(hardware.grey).stroke({ width: 2, color: INK });
  g.rect(-6.5, -11.5, 6, 2.6).rect(-6.5, -7.5, 6, 2.6).circle(4.5, -8.5, 2.8).fill(INK);
  g.circle(0, -35.5, 12.2).fill(white).stroke({ width: LINE, color: INK });
  g.ellipse(0, -34.6, 9.2, 8.2).fill(hardware.visor).stroke({ width: 2, color: INK });
  g.ellipse(-3, -37.4, 3.4, 2.2).fill({ color: hardware.badge, alpha: 0.75 });
}

/** A stripe round a limb, across the way it runs. */
function stripe(g: GraphicsContext, [x, y]: Pt, along: number, wide: number): void {
  const [c, s] = [Math.cos(along), Math.sin(along)];
  const at = (a: number, b: number) => [x + c * a - s * b, y + s * a + c * b];
  g.poly([...at(-3, -wide / 2), ...at(3, -wide / 2), ...at(3, wide / 2), ...at(-3, wide / 2)]).fill(hardware.suitStripe);
}

const contexts = new Map<string, GraphicsContext>();
const keyOf = ({ outside, striped, wears, look: { skin, hair, style, pose } }: CrewFigure): string => (outside ? `suit:${pose}:${striped === true}` : `person:${wears}:${skin}:${hair}:${style}:${pose}`);

/** This figure's drawing: made once for each look and kept, since there are only so many. */
function contextOf(f: CrewFigure): GraphicsContext {
  const key = keyOf(f);
  let g = contexts.get(key);
  if (!g) {
    g = new GraphicsContext();
    if (f.outside) suit(g, f);
    else person(g, f);
    contexts.set(key, g);
  }
  return g;
}

/** Someone, as a picture kept for each look. A figure is drawn about four times as big as it's shown. */
const figurePicture = (f: CrewFigure): Container => picture(keyOf(f), 0.6, () => new Graphics(contextOf(f)));

/** A soft shadow under someone, their own length. */
const shadowContext = new GraphicsContext().ellipse(0, 3, 15, 46).fill({ color: INK, alpha: 0.26 });

export interface CrewDrawing {
  g: Container;
  /** Lets everyone drift (#337): `clock` stops while the game is paused, and `still` holds them where they are. */
  drift(clock: number, still: boolean): void;
}

/** These people, each at their place. */
export function drawCrew(figures: CrewFigure[]): CrewDrawing {
  const g = new Container();
  g.label = "Crew";
  const tethers = new Graphics();
  if (figures.some((f) => f.tether)) g.addChild(tethers);
  const bodies = figures.map((f) => {
    const scale = f.size / TALL;
    const [shadow, body] = [new Graphics(shadowContext), figurePicture(f)];
    shadow.scale.set(scale);
    body.scale.set(f.look.flip ? -scale : scale, scale);
    g.addChild(shadow, body);
    return { f, shadow, body };
  });
  const drift = (clock: number, still: boolean): void => {
    tethers.clear();
    for (const { f, shadow, body } of bodies) {
      const by = driftAt(f, clock, still);
      const [x, y] = [f.x + by.x, f.y + by.y];
      body.position.set(x, y);
      shadow.position.set(x + 1.5, y + 2.5);
      shadow.rotation = body.rotation = f.heading + Math.PI / 2 + by.turn;
      if (f.tether) drawTether(tethers, f.tether, { x, y });
    }
  };
  drift(0, true);
  return { g, drift };
}

/** A slack line from a spacewalker to the hull. */
function drawTether(g: Graphics, from: Point, to: Point): void {
  const [mx, my] = [(from.x + to.x) / 2, (from.y + to.y) / 2];
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  for (const [width, color] of [[2, INK], [1, hardware.badge]] as const) g.moveTo(from.x, from.y).quadraticCurveTo(mx - dy * 0.3, my + dx * 0.3, to.x, to.y).stroke({ width, color, cap: "round" });
}
