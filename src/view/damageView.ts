// Damage drawn on the illustration (#272), from damageLook.ts: smoke, the glow
// of a fire, holes venting mist, scorch marks and a strike's flash.
import { Container, Graphics } from "pixi.js";
import type { Placement } from "../sim";
import { flashStrength, puffs, type OuterSpot, type Vent } from "./damageLook";
import { hullBounds, WALL } from "./geometry";
import { damage } from "./palette";

/** Smoke filling a module, at its thickest: its alpha says how thick it is now. Never so thick that crew and equipment can't be made out through it (#338). */
export function drawHaze(module: Placement): Graphics {
  const { left, top, width, height } = hullBounds(module);
  const [w, h] = [width - WALL * 2, height - WALL * 2];
  const g = new Graphics().roundRect(left + WALL, top + WALL, w, h, 4).fill({ color: damage.smoke, alpha: 0.38 });
  // Billows, inside the walls: many faint ones, so none has an edge.
  const r = Math.min(w, h) * 0.2;
  for (let i = 0; i < 16; i++) {
    const [u, v] = [(i * 0.618) % 1, (i * 0.381 + 0.13) % 1];
    const [x, y] = [left + WALL + r + u * (w - 2 * r), top + WALL + r + v * (h - 2 * r)];
    const colour = i % 3 === 0 ? damage.soot : damage.smoke;
    for (const t of [1, 0.7]) g.circle(x, y, r * t).fill({ color: colour, alpha: 0.045 });
  }
  g.label = "Smoke";
  g.alpha = 0;
  return g;
}

/** The light of a fire on the room round it. */
export function drawFireGlow(module: Placement, size: "small" | "large"): Graphics {
  const { left, top, width, height } = hullBounds(module);
  const g = new Graphics();
  // Brightest round the flames, in the corner, and fading across the room.
  const [w, h] = [width - WALL * 2, height - WALL * 2];
  const reach = Math.min(w, h) * (size === "large" ? 1.25 : 0.8);
  for (let i = 1; i <= 8; i++) {
    const [across, up] = [Math.min(w, (reach * i) / 8), Math.min(h, (reach * i) / 8)];
    g.roundRect(left + WALL, top + height - WALL - up, across, up, 4).fill({ color: damage.flame, alpha: 0.045 });
  }
  return g;
}

/** A scorch mark: soot spread round where something hit or failed. */
export function drawScorch({ x, y, out }: OuterSpot, r: number): Graphics {
  const g = new Graphics();
  // Mostly on the hull, inward of its edge.
  const [cx, cy] = [x - out[0] * r * 0.45, y - out[1] * r * 0.45];
  for (const [t, alpha] of [[1, 0.22], [0.72, 0.35], [0.42, 0.6]] as const) g.circle(cx, cy, r * t).fill({ color: damage.soot, alpha });
  // Streaks thrown out from the middle.
  for (let i = 0; i < 7; i++) {
    const angle = i * 0.9 + 0.3;
    const reach = r * (1.1 + 0.35 * ((i * 0.618) % 1));
    g.moveTo(cx, cy).lineTo(cx + Math.cos(angle) * reach, cy + Math.sin(angle) * reach);
  }
  g.stroke({ width: 1.2, color: damage.soot, alpha: 0.45 });
  g.label = "Scorch mark";
  return g;
}

/** A hole: scorched round, with a jet of mist while there's air to let out. */
export function drawVent(vent: Vent): { g: Container; show(clock: number, steady: boolean, pressure: number): void } {
  const g = new Container();
  const large = vent.size === "large";
  const hole = drawScorch(vent, large ? 9 : 6);
  hole.circle(vent.x - vent.out[0] * 2, vent.y - vent.out[1] * 2, large ? 3 : 1.8).fill(damage.soot);
  const jet = new Graphics();
  jet.label = "Leak";
  g.addChild(hole, jet);
  const reach = large ? 40 : 24;
  return {
    g,
    show: (clock, steady, pressure) => {
      jet.clear();
      if (pressure < 0.02) return;
      for (const t of puffs(clock, steady)) {
        const d = t * reach * (0.4 + 0.6 * pressure);
        jet.circle(vent.x + vent.out[0] * d, vent.y + vent.out[1] * d, (large ? 2.5 : 1.5) + t * (large ? 7 : 4.5)).fill({ color: damage.mist, alpha: (1 - t) * 0.5 * (0.4 + 0.6 * pressure) });
      }
    },
  };
}

/** A strike's flash, drawn afresh while it lasts. */
export function drawFlash(g: Graphics, strike: { tick: number; lasts: number; at: OuterSpot }, moment: number, steady: boolean): void {
  const strength = flashStrength(strike.tick, moment, strike.lasts, steady);
  if (strength === 0) return;
  const { x, y } = strike.at;
  const r = 10 + 16 * (1 - strength);
  g.circle(x, y, r).fill({ color: damage.spark, alpha: 0.35 * strength });
  g.star(x, y, 8, r * 1.2, r * 0.35).fill({ color: damage.spark, alpha: strength });
  g.circle(x, y, r * 0.4).fill({ color: damage.mist, alpha: strength });
}
