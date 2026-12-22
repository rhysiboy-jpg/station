// A Mission patch drawn from its data (#296): polygons and lines in a box 100
// across, so the page can show them as SVG and the station's drawing can use
// the same ones. Pure, and no image files.
import { PATCH_COLOURS, PATCH_SHAPES, PATCH_SYMBOLS, type MissionPatch, type PatchShape, type PatchSymbol } from "../sim";
import { esc } from "../ui/html";
import { patchColours } from "./palette";

export type Point = readonly [number, number];

/** One piece of a patch: a filled polygon, or an open or closed line. */
export type PatchPart = { points: Point[]; fill: number } | { points: Point[]; stroke: number; width: number; closed: boolean };

/** Which of the patch's colours a piece of a symbol takes. */
type Ink = "ground" | "symbol" | "detail";
type SymbolPart = { points: Point[]; ink: Ink; line?: number };

/** Points along an ellipse's arc, from one angle to another, in radians. */
function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps: number): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / steps;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as const;
  });
}
const TAU = Math.PI * 2;
const disc = (cx: number, cy: number, r: number): Point[] => arc(cx, cy, r, r, 0, TAU, 32).slice(0, -1);
const turned = (points: Point[], a: number): Point[] => points.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)] as const);
const mirrored = (points: Point[]): Point[] => points.map(([x, y]) => [-x, y] as const);
const star = (cx: number, cy: number, r: number): Point[] =>
  Array.from({ length: 8 }, (_, i) => {
    const a = (i * TAU) / 8 - TAU / 4;
    const reach = i % 2 === 0 ? r : r * 0.28;
    return [cx + reach * Math.cos(a), cy + reach * Math.sin(a)] as const;
  });

/** Each shape's outline, and the circle its symbol is drawn in. */
export const SHAPES: Record<PatchShape, { outline: Point[]; symbol: { x: number; y: number; r: number } }> = {
  round: { outline: disc(50, 50, 46), symbol: { x: 50, y: 50, r: 36 } },
  shield: {
    outline: [[8, 8], [92, 8], ...arc(8, 40, 84, 60, 0, Math.PI / 3, 12), ...arc(92, 40, 84, 60, (Math.PI * 2) / 3, Math.PI, 12)],
    symbol: { x: 50, y: 43, r: 30 },
  },
  hexagon: { outline: arc(50, 50, 46, 46, -TAU / 4, TAU * 0.75, 6).slice(0, -1), symbol: { x: 50, y: 50, r: 33 } },
  diamond: { outline: [[50, 3], [97, 50], [50, 97], [3, 50]], symbol: { x: 50, y: 50, r: 27 } },
  arch: { outline: [...arc(50, 45, 40, 40, Math.PI, TAU, 24), [90, 95], [10, 95]], symbol: { x: 50, y: 52, r: 33 } },
  oval: { outline: arc(50, 50, 47, 37, 0, TAU, 40).slice(0, -1), symbol: { x: 50, y: 50, r: 29 } },
};

const ring = (from: number, to: number): Point[] => turned(arc(0, 0, 0.92, 0.26, from, to, 20), -0.35);
const horizon: Point[] = arc(0, 1.15, 1.3, 1, Math.PI * 1.25, Math.PI * 1.75, 20);
const leaf: Point[] = [[0, 0.1], [0.12, -0.28], [0.45, -0.52], [0.78, -0.5], [0.66, -0.16], [0.36, 0.08]];
const fin: Point[] = [[0.22, 0.02], [0.52, 0.5], [0.2, 0.4]];

/** Each symbol, in a circle of radius 1, y down, back to front. */
export const SYMBOLS: Record<PatchSymbol, SymbolPart[]> = {
  star: [
    { points: star(-0.06, 0.04, 0.9), ink: "symbol" },
    { points: star(0.56, -0.56, 0.2), ink: "detail" },
    { points: star(-0.56, 0.58, 0.14), ink: "detail" },
  ],
  planet: [
    { points: ring(Math.PI, TAU), ink: "detail", line: 0.12 },
    { points: disc(0, 0, 0.55), ink: "symbol" },
    { points: ring(0.15, Math.PI - 0.15), ink: "ground", line: 0.26 },
    { points: ring(0, Math.PI), ink: "detail", line: 0.12 },
  ],
  rocket: [
    { points: fin, ink: "detail" },
    { points: mirrored(fin), ink: "detail" },
    { points: [[0, -0.95], [0.14, -0.72], [0.23, -0.4], [0.24, 0.1], [0.16, 0.45], [-0.16, 0.45], [-0.24, 0.1], [-0.23, -0.4], [-0.14, -0.72]], ink: "symbol" },
    { points: disc(0, -0.32, 0.11), ink: "ground" },
    { points: [[-0.13, 0.54], [0.13, 0.54], [0, 0.95]], ink: "detail" },
  ],
  comet: [
    { points: [[-0.5, 0.1], [0.62, -0.72], [-0.12, 0.46]], ink: "detail" },
    { points: [[-0.62, 0.12], [0.1, -0.72], [-0.4, 0.2]], ink: "detail" },
    { points: [[-0.24, 0.6], [0.78, -0.12], [-0.3, 0.4]], ink: "detail" },
    { points: disc(-0.4, 0.38, 0.36), ink: "ground" },
    { points: disc(-0.4, 0.38, 0.29), ink: "symbol" },
  ],
  sunrise: [
    { points: disc(0, 0.12, 0.38), ink: "detail" },
    ...[-150, -120, -90, -60, -30].map((degrees): SymbolPart => {
      const a = (degrees * Math.PI) / 180;
      return { points: [[0.54 * Math.cos(a), 0.12 + 0.54 * Math.sin(a)], [0.84 * Math.cos(a), 0.12 + 0.84 * Math.sin(a)]], ink: "detail", line: 0.09 };
    }),
    { points: horizon.slice(3, -3), ink: "ground", line: 0.14 },
    { points: [...horizon, ...arc(0, 0, 0.98, 0.98, 0.43, Math.PI - 0.43, 20)], ink: "symbol" },
  ],
  seedling: [
    { points: [[0, 0.62], [0, 0.02]], ink: "symbol", line: 0.12 },
    { points: leaf, ink: "symbol" },
    { points: mirrored(leaf).map(([x, y]) => [x * 0.85, y * 0.85 + 0.22] as const), ink: "symbol" },
    { points: [[-0.62, 0.68], [0.62, 0.68]], ink: "detail", line: 0.12 },
  ],
  summit: [
    { points: [[-0.84, 0.5], [-0.12, -0.78], [0.6, 0.5]], ink: "symbol" },
    { points: [[0.02, 0.5], [0.44, -0.16], [0.84, 0.5]], ink: "ground", line: 0.12 },
    { points: [[0.02, 0.5], [0.44, -0.16], [0.84, 0.5]], ink: "symbol" },
    { points: [[-0.44, -0.2], [-0.12, -0.78], [0.2, -0.2], [0.02, -0.06], [-0.12, -0.24], [-0.28, -0.06]], ink: "ground", line: 0.08 },
    { points: [[-0.4, -0.26], [-0.12, -0.78], [0.16, -0.26], [0.02, -0.14], [-0.12, -0.32], [-0.28, -0.14]], ink: "detail" },
  ],
  wings: [
    { points: [[-0.3, 0], [0.3, 0]], ink: "symbol", line: 0.1 },
    { points: [[0, -0.62], [0.15, -0.44], [0.15, 0.5], [-0.15, 0.5], [-0.15, -0.44]], ink: "symbol" },
    ...[-1, 1].flatMap((side): SymbolPart[] => [
      { points: [[side * 0.28, -0.34], [side * 0.9, -0.34], [side * 0.9, 0.34], [side * 0.28, 0.34]], ink: "detail" },
      { points: [[side * 0.59, -0.34], [side * 0.59, 0.34]], ink: "ground", line: 0.05 },
      { points: [[side * 0.28, 0], [side * 0.9, 0]], ink: "ground", line: 0.05 },
    ]),
  ],
};

/** How wide the border is, in the box 100 across. */
export const BORDER = 5;

/** The patch's pieces, back to front. */
export function patchParts(patch: MissionPatch): PatchPart[] {
  const { outline, symbol } = SHAPES[patch.shape];
  const ground = patchColours[patch.ground];
  const front = patchColours[patch.symbolColour];
  const detail = patch.trim ? patchColours[patch.trim] : front;
  const inks: Record<Ink, number> = { ground, symbol: front, detail };
  return [
    { points: outline, fill: ground },
    ...SYMBOLS[patch.symbol].map(({ points, ink, line }): PatchPart => {
      const placed = points.map(([x, y]) => [symbol.x + x * symbol.r, symbol.y + y * symbol.r] as const);
      return line === undefined ? { points: placed, fill: inks[ink] } : { points: placed, stroke: inks[ink], width: line * symbol.r, closed: false };
    }),
    { points: outline, stroke: detail, width: BORDER, closed: true },
  ];
}

/** The patch in words, for anyone who can't see it. */
export function patchInWords(patch: MissionPatch): string {
  const colours = [patch.ground, patch.symbolColour, ...(patch.trim ? [patch.trim] : [])].map((c) => PATCH_COLOURS[c].toLowerCase());
  const last = colours.pop();
  return `Mission patch of ${patch.name}: ${PATCH_SHAPES[patch.shape].toLowerCase()}, ${PATCH_SYMBOLS[patch.symbol].toLowerCase()}, in ${colours.join(", ")} and ${last}`;
}

/** The patch as SVG markup, which fills whatever holds it. */
export function patchSvg(patch: MissionPatch): string {
  const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;
  const at = (points: Point[]) => points.map(([x, y]) => `${+x.toFixed(2)},${+y.toFixed(2)}`).join(" ");
  const parts = patchParts(patch).map((p) =>
    "fill" in p
      ? `<polygon points="${at(p.points)}" fill="${hex(p.fill)}"/>`
      : `<${p.closed ? "polygon" : "polyline"} points="${at(p.points)}" fill="none" stroke="${hex(p.stroke)}" stroke-width="${+p.width.toFixed(2)}" stroke-linejoin="round"/>`,
  );
  return `<svg viewBox="0 0 100 100" role="img" aria-label="${esc(patchInWords(patch))}">${parts.join("")}</svg>`;
}
