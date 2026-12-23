// For the browser benchmark only (#307): draws the view without some of its
// parts, to find what each costs. `?without=earth,crew` in the address of a
// build made with `--mode bench`; the game as published leaves nothing out,
// and has none of this in it.
import type { Container } from "pixi.js";
import { EQUIPMENT_TYPES } from "../sim";

const BENCH = import.meta.env.MODE === "bench";

/** What can be left out, and the labels of what draws it. No labels: whoever draws it asks `leftOut`. */
export const PARTS = {
  earth: [],
  "smooth edges": [],
  "off-screen": [],
  "panel lines": [],
  hulls: ["Hull"],
  decks: ["Deck"],
  "room light": ["Room light"],
  "window glow": ["Window glow"],
  "rack lights": ["Rack light"],
  fittings: ["Fittings"],
  equipment: BENCH ? Object.values(EQUIPMENT_TYPES).map((t) => t.name) : [],
  crew: ["Crew"],
  names: ["Name"],
} as const satisfies Record<string, readonly string[]>;
export type Part = keyof typeof PARTS;

const out: ReadonlySet<string> = new Set(BENCH ? (new URLSearchParams(location.search).get("without") ?? "").split(",") : []);

/** Whether the benchmark is leaving this part out. */
export const leftOut = (part: Part): boolean => BENCH && out.has(part);

/** Stops a station's drawing from drawing the parts left out, and with "off-screen", whatever lies outside the screen. */
export function hideLeftOut(drawing: Container, screen: { width: number; height: number }): void {
  if (!BENCH || out.size === 0) return;
  const labels = new Set<string>(Object.entries(PARTS).flatMap(([part, names]) => (out.has(part) ? names : [])));
  const hide = (c: Container): void => {
    if (labels.has(c.label)) c.renderable = false;
    else c.children.forEach(hide);
  };
  hide(drawing);
  if (!leftOut("off-screen")) return;
  for (const child of drawing.children) {
    const { minX, minY, maxX, maxY } = child.getBounds();
    if (maxX > minX && (maxX < 0 || maxY < 0 || minX > screen.width || minY > screen.height)) child.renderable = false;
  }
}
