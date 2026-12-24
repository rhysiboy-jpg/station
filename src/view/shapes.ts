// Small rounded shapes with few corners (#341). Pixi rounds every shape as finely as if it were big, and the
// Illustrated look draws thousands of them: at a few px across, nobody can see the difference, but the graphics card can.
import type { Graphics, GraphicsContext } from "pixi.js";

/** How many straight pieces turn a quarter circle this big: Pixi's own count from about 6 px, where they'd show. */
const turnsOf = (r: number): number => (r <= 1 ? 1 : r <= 2.6 ? 2 : r <= 4 ? 3 : Math.ceil(2.3 * Math.sqrt(2 * r)));

/** A rectangle with rounded corners. */
export function rounded<G extends Graphics | GraphicsContext>(g: G, x: number, y: number, w: number, h: number, radius: number): G {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  const turns = turnsOf(r);
  const points: number[] = [];
  for (const [cx, cy, from] of [[x + w - r, y + r, -1], [x + w - r, y + h - r, 0], [x + r, y + h - r, 1], [x + r, y + r, 2]] as const)
    for (let i = 0; i <= turns; i++) {
      const a = ((from + i / turns) * Math.PI) / 2;
      points.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
  return g.poly(points) as G;
}

/** A disc. */
export function disc<G extends Graphics | GraphicsContext>(g: G, x: number, y: number, r: number): G {
  const corners = turnsOf(r) * 4 + 4;
  return g.poly(Array.from({ length: corners * 2 }, (_, i) => (i % 2 ? y + Math.sin(((i - 1) * Math.PI) / corners) * r : x + Math.cos((i * Math.PI) / corners) * r))) as G;
}
