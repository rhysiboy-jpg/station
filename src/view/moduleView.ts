// A module drawn as hardware in the Illustrated look (#268), from its look
// (moduleLook.ts): the silhouette, then its details. Drawn along the module's
// long side, then turned to lie as the module does, so a detail is drawn once
// whichever way the module is turned.
import { Container, Graphics } from "pixi.js";
import { portsOf, type Placement } from "../sim";
import type { ModuleLook } from "./moduleLook";
import { hardware } from "./palette";

/** A module's rectangle in grid space, inset from its cells. */
export interface ModuleRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function drawIllustratedModule(placement: Placement, rect: ModuleRect, look: ModuleLook, cell: number): Container {
  const vertical = rect.height > rect.width;
  const L = vertical ? rect.height : rect.width;
  const S = vertical ? rect.width : rect.height;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const holder = new Container();
  holder.position.set(cx, cy);
  if (vertical) holder.rotation = Math.PI / 2;

  // Which end (along the long side, -1 or 1) a port of this kind is at: 0 for the middle.
  const endOf = (kind: "docking" | "spin"): number => {
    const port = portsOf(placement).find((p) => p.kind === kind);
    if (!port) return 0;
    const along = vertical ? port.y * cell + cell / 2 - cy : port.x * cell + cell / 2 - cx;
    return Math.abs(along) < 1 ? 0 : Math.sign(along);
  };

  const g = new Graphics();
  const { hull, trim, glow } = look.colours;
  const x0 = -L / 2;
  const y0 = -S / 2;

  switch (look.silhouette) {
    case "hull": {
      g.roundRect(x0, y0, L, S, 6).fill(hull).stroke({ width: 1.5, color: trim });
      // Quilted thermal blanket: faint seams across, and darker end rings.
      for (let x = x0 + 14; x < L / 2 - 6; x += 14) g.moveTo(x, y0 + 2).lineTo(x, -y0 - 2);
      g.stroke({ width: 1, color: trim, alpha: 0.35 });
      g.rect(x0 + 1, y0 + 3, 3, S - 6).rect(L / 2 - 4, y0 + 3, 3, S - 6).fill({ color: trim, alpha: 0.6 });
      break;
    }
    case "expandable": {
      g.ellipse(0, 0, L / 2, S / 2).fill(hull).stroke({ width: 1.5, color: trim });
      for (const k of [0.72, 0.45]) g.ellipse(0, 0, (L / 2) * k, (S / 2) * k).stroke({ width: 1, color: trim, alpha: 0.45 });
      break;
    }
    case "rim": {
      // Edge-on, the ring's rim curves away at either end.
      const bow = Math.min(5, S * 0.15);
      g.moveTo(x0, y0 + bow)
        .quadraticCurveTo(0, y0 - bow, -x0, y0 + bow)
        .lineTo(-x0, -y0 - bow)
        .quadraticCurveTo(0, -y0 + bow, x0, -y0 - bow)
        .closePath()
        .fill(hull)
        .stroke({ width: 1.5, color: trim });
      for (let x = x0 + 24; x < L / 2 - 8; x += 24) g.moveTo(x, y0 + 3).lineTo(x, -y0 - 3);
      g.stroke({ width: 1, color: trim, alpha: 0.5 });
      break;
    }
    case "lattice": {
      // Open truss: two longerons, cross members, and diagonal bracing.
      g.moveTo(x0, y0 + 2).lineTo(-x0, y0 + 2).moveTo(x0, -y0 - 2).lineTo(-x0, -y0 - 2).stroke({ width: 2.5, color: hull });
      const bay = S;
      for (let x = x0; x <= L / 2 + 0.5; x += bay) g.moveTo(x, y0 + 2).lineTo(x, -y0 - 2);
      for (let x = x0; x + bay <= L / 2 + 0.5; x += bay) g.moveTo(x, y0 + 2).lineTo(x + bay, -y0 - 2).moveTo(x, -y0 - 2).lineTo(x + bay, y0 + 2);
      g.stroke({ width: 1.2, color: hull, alpha: 0.85 });
      break;
    }
    case "cabinet": {
      g.rect(x0, y0, L, S).fill(hull).stroke({ width: 1.5, color: trim });
      break;
    }
    case "payload": {
      g.roundRect(x0, y0, L, S, 3).fill(hull).stroke({ width: 1.5, color: trim });
      // The experiment inside, wrapped in blanket.
      g.roundRect(x0 + 6, y0 + 6, L - 12, S - 12, 3).fill({ color: trim, alpha: 0.5 }).stroke({ width: 1, color: trim });
      break;
    }
    case "craft": {
      // Broad at its docking port, tapering away from it.
      const end = endOf("docking") || 1;
      const broad = end * (L / 2);
      const narrow = -broad;
      const n = S * 0.22;
      g.poly([broad, y0, broad, -y0, narrow, -y0 - n, narrow, y0 + n]).fill(hull).stroke({ width: 1.5, color: trim, join: "round" });
      // Heat shield band at the narrow end.
      g.rect(Math.min(narrow, narrow + end * 4), y0 + n, 4, S - 2 * n).fill({ color: hardware.steel, alpha: 0.8 });
      break;
    }
  }

  for (const detail of look.details) {
    switch (detail) {
      case "windows": {
        // Window ports along one side, lit from inside.
        const y = -y0 - 5;
        for (let x = x0 + 9; x <= L / 2 - 8; x += 12) {
          g.circle(x, y, 2.4).fill(hardware.glass);
          g.circle(x, y, 1.3).fill({ color: glow ?? hardware.windowLight, alpha: 0.9 });
        }
        break;
      }
      case "sleep-hatches": {
        // Sleep-station hatches along the other side.
        for (let x = x0 + 10; x <= L / 2 - 12; x += 16) g.roundRect(x, y0 + 4, 7, 5, 1).fill(hardware.grey).stroke({ width: 0.8, color: hardware.steel });
        break;
      }
      case "rack-bay": {
        const h = Math.max(8, S * 0.5);
        g.rect(x0 + 7, -h / 2, L - 14, h).fill({ color: hardware.steel, alpha: 0.9 });
        for (let x = x0 + 12; x < L / 2 - 8; x += 7) g.moveTo(x, -h / 2 + 1).lineTo(x, h / 2 - 1);
        g.stroke({ width: 1, color: hardware.grey, alpha: 0.7 });
        if (glow) for (let x = x0 + 15; x < L / 2 - 8; x += 14) g.circle(x, -h / 2 + 3, 0.9).fill({ color: glow, alpha: 0.8 });
        break;
      }
      case "tanks": {
        const count = Math.max(1, Math.floor(L / 22));
        const r = Math.min(S * 0.24, (L / count) * 0.32);
        for (let i = 0; i < count; i++) {
          const x = x0 + (L / count) * (i + 0.5);
          g.circle(x, 0, r).fill(hardware.grey).stroke({ width: 1, color: hardware.steel });
          g.circle(x - r * 0.3, -r * 0.3, r * 0.3).fill({ color: hardware.blanket, alpha: 0.6 });
        }
        break;
      }
      case "pipes": {
        for (const y of [-S * 0.36, S * 0.36]) g.moveTo(x0 + 5, y).lineTo(-x0 - 5, y);
        g.stroke({ width: 1.5, color: hardware.steel, alpha: 0.8 });
        break;
      }
      case "glazing": {
        // Glazed panels, lit by the grow lights behind them.
        const inset = 6;
        g.rect(x0 + inset, y0 + inset, L - inset * 2, S - inset * 2).fill({ color: glow ?? hardware.glass, alpha: 0.6 });
        for (let x = x0 + inset + 12; x < L / 2 - inset; x += 12) g.moveTo(x, y0 + inset).lineTo(x, -y0 - inset);
        g.moveTo(x0 + inset, 0).lineTo(-x0 - inset, 0);
        g.stroke({ width: 1, color: trim, alpha: 0.8 });
        break;
      }
      case "workbench": {
        g.rect(x0 + 8, -S * 0.22, L - 16, S * 0.44).fill(hardware.steel);
        for (let x = x0 + 13; x < L / 2 - 12; x += 11) g.rect(x, -S * 0.12, 5, S * 0.24).fill(hardware.grey);
        break;
      }
      case "collar-ring": {
        const r = S * 0.32;
        g.circle(0, 0, r).fill(hardware.glass).stroke({ width: 4, color: hardware.steel });
        g.circle(0, 0, r * 0.45).stroke({ width: 1.5, color: hardware.grey });
        break;
      }
      case "docking-adapters": {
        g.circle(0, 0, S * 0.24).stroke({ width: 3, color: hardware.steel });
        break;
      }
      case "bearing": {
        const x = endOf("spin") * (L / 2 - S * 0.35);
        g.circle(x, 0, S * 0.3).stroke({ width: 3, color: hardware.steel });
        g.circle(x, 0, S * 0.14).fill(hardware.grey);
        break;
      }
      case "outer-hatch": {
        g.circle(0, 0, S * 0.28).fill(hardware.grey).stroke({ width: 2.5, color: hardware.steel });
        g.moveTo(-S * 0.14, 0).lineTo(S * 0.14, 0).stroke({ width: 1.5, color: hardware.steel });
        break;
      }
      case "handrails": {
        for (const y of [-S * 0.24, S * 0.24]) g.moveTo(x0 + 6, y).lineTo(-x0 - 6, y);
        g.stroke({ width: 1, color: hardware.grey });
        for (let x = x0 + 10; x < L / 2 - 6; x += 10) g.moveTo(x, -S * 0.24 - 1.5).lineTo(x, -S * 0.24 + 1.5).moveTo(x, S * 0.24 - 1.5).lineTo(x, S * 0.24 + 1.5);
        g.stroke({ width: 1, color: hardware.grey, alpha: 0.8 });
        break;
      }
    }
  }
  holder.addChild(g);
  return holder;
}
