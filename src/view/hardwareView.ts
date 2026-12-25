// Equipment outside a module, drawn as hardware in the Illustrated look (#269,
// #333): big enough to fill most of the cell it takes up, with a dark outline
// and a shadow, and each a different shape.
import { Graphics } from "pixi.js";
import { EQUIPMENT_TYPES, type EquipmentType, type EquipmentTypeId, type PlacedPort } from "../sim";
import { grimeTint, multiply } from "./damageLook";
import { hardwareLook, type EquipmentState } from "./equipmentLook";
import { CELL, edgeFrame, outwardRect } from "./geometry";
import { nightTint } from "./moduleView";
import { blend, hardware } from "./palette";
import { disc } from "./shapes";

/** A piece's drawing, and how to show its state (#269) and the night on it. */
export interface HardwareDrawing {
  g: Graphics;
  show(state: EquipmentState | undefined): void;
  night(n: number): void;
}

const INK = hardware.ink;
const EDGE = { width: 1.1, color: INK, join: "bevel" } as const;
const FINE = { width: 0.7, color: INK, join: "bevel" } as const;
/** Where a piece a cell long starts and ends, out from the hull: just inside the cell it takes up, which runs from 6 to 54. */
const NEAR = 9;
const FAR = 51;
/** Where its shadow falls on what's under it. */
const SHADOW = [1.5, 2.5] as const;

/**
 * A piece outside a module: solar cells on a mast that turns them to the sun,
 * white radiator panels that glow with the heat they dump, a dish or a flat
 * array, or shield tiles; `grime` is how worn it looks, 0 to 1. A piece across two hardpoints stands at its own,
 * with a box at its `partner`; one longer than a cell reaches `length` cells out (#352). From `far` out, fine lines are left off (#273).
 */
export function drawHardware(hardpoint: PlacedPort, equipment: EquipmentTypeId, far = false, partner?: PlacedPort, grime = 0, length = (EQUIPMENT_TYPES[equipment] as EquipmentType).length ?? 1): HardwareDrawing {
  const g = new Graphics();
  g.label = EQUIPMENT_TYPES[equipment].name;
  const look = hardwareLook(equipment);
  // What dims in Eclipse: everything but solar cells and a radiator's glow, which show their own state.
  const base = new Graphics();
  g.addChild(base);
  // Wear dulls the metal, never a glow, which says how hard a radiator is working (#338).
  const worn = grimeTint(grime);
  const night = (n: number) => void (base.tint = multiply(nightTint(n), worn));
  base.tint = worn;
  const still = { g, show: () => {}, night };
  /** A point `out` px off the hull and `along` it. */
  const spot = (at: PlacedPort, out: number, along: number): [number, number] => {
    const f = edgeFrame(at);
    return [f.x + f.out[0] * out + f.along[0] * along, f.y + f.out[1] * out + f.along[1] * along];
  };
  const line = (on: Graphics, from: [number, number], to: [number, number], at = hardpoint) => on.moveTo(...spot(at, ...from)).lineTo(...spot(at, ...to));
  const shadowed = (on: Graphics, poly: number[]): Graphics => {
    on.poly(poly.map((v, i) => v + SHADOW[i % 2]!)).fill({ color: INK, alpha: 0.28 });
    return on.poly(poly);
  };
  // The bracket and mast it's held by.
  const mount = (length: number, at = hardpoint) => {
    base.poly(outwardRect(at, 2, length - 2, 4.5)).fill(hardware.grey).stroke(FINE);
    base.poly(outwardRect(at, 0, 4.5, 14)).fill(hardware.steel).stroke(FINE);
  };

  if (look.shape === "panel") {
    const art = new Graphics();
    art.tint = worn;
    g.addChild(art);
    mount(NEAR + 1);
    const end = FAR + (length - 1) * CELL;
    let shown = "";
    const draw = (face: number, lit: number) => {
      const key = `${Math.round(face * 40)}:${Math.round(lit * 40)}`;
      if (key === shown) return;
      shown = key;
      art.clear();
      const span = 44 * face;
      const cells = blend(hardware.solarDark, look.body, lit);
      if (look.style === "roll-out") {
        // Two blankets unrolled from a drum at the mast, a boom between them.
        const wide = span * 0.41;
        for (const side of [-1, 1]) {
          const mid = side * span * 0.28;
          const [a, b] = [mid - wide / 2, mid + wide / 2];
          shadowed(art, [...spot(hardpoint, NEAR, a), ...spot(hardpoint, end, a), ...spot(hardpoint, end, b), ...spot(hardpoint, NEAR, b)]).fill(cells).stroke(EDGE);
          if (!far) for (let d = NEAR + 6; d < end - 2; d += 5) line(art, [d, a], [d, b]);
          if (!far) art.stroke({ width: 0.8, color: look.trim, alpha: 0.6 });
        }
        line(art, [NEAR, 0], [end, 0]).stroke({ width: 2, color: look.trim });
        for (const [width, colour] of [[5, INK], [3.2, look.trim]] as const) {
          for (const d of [NEAR + 0.5, end]) line(art, [d, -span / 2], [d, span / 2]);
          art.stroke({ width, color: colour });
        }
        return;
      }
      // Cells in a pale frame, four rows of two to a cell of the grid: they close up as it turns edge-on.
      shadowed(art, outwardRect(hardpoint, NEAR, end - NEAR, span)).fill(look.trim).stroke(EDGE);
      const rows = far ? 1 : 4 * length;
      const deep = (end - NEAR - 2.4) / rows;
      const [a, b] = [0.8, Math.max(1, span / 2 - 2)];
      for (let i = 0; i < rows; i++)
        for (const side of [-1, 1]) {
          const [from, to] = [NEAR + 1.9 + i * deep, NEAR + 1.9 + (i + 1) * deep - 1.4];
          art.poly([...spot(hardpoint, from, side * a), ...spot(hardpoint, to, side * a), ...spot(hardpoint, to, side * b), ...spot(hardpoint, from, side * b)]);
        }
      art.fill(cells);
    };
    draw(1, 1);
    return { g, show: (state) => draw(state?.panel?.face ?? 1, state?.panel?.lit ?? 1), night };
  }
  if (look.shape === "fins") {
    mount(NEAR + 1);
    const lines = new Graphics();
    lines.tint = worn;
    const glow = new Graphics();
    if (look.style === "roll-out") {
      // Folded out like a screen: leaves on a scissor frame.
      const leaves = 5;
      const leaf = (FAR - NEAR) / leaves;
      const half = 17;
      const leafShape = (i: number): number[] => {
        const lean = i % 2 === 0 ? 3.5 : -3.5;
        return [...spot(hardpoint, NEAR + i * leaf, -half - lean), ...spot(hardpoint, NEAR + (i + 1) * leaf, -half + lean), ...spot(hardpoint, NEAR + (i + 1) * leaf, half + lean), ...spot(hardpoint, NEAR + i * leaf, half - lean)];
      };
      for (let i = 0; i < leaves; i++) {
        shadowed(base, leafShape(i)).fill(i % 2 ? hardware.panel : look.body);
        glow.poly(leafShape(i)).fill(look.light ?? look.body);
        lines.poly(leafShape(i)).stroke(EDGE);
      }
    } else {
      // A flat panel with its coolant pipe running up and down it.
      const body = outwardRect(hardpoint, NEAR, FAR - NEAR, 36);
      shadowed(base, body).fill(look.body);
      glow.poly(body).fill(look.light ?? look.body);
      lines.poly(body).stroke(EDGE);
      if (!far) {
        const [from, to] = [NEAR + 5, FAR - 5];
        const runs = [-13, -6.5, 0, 6.5, 13];
        lines.moveTo(...spot(hardpoint, NEAR, runs[0]!));
        runs.forEach((a, i) => lines.lineTo(...spot(hardpoint, i % 2 ? to : from, a)).lineTo(...spot(hardpoint, i % 2 ? from : to, a)));
        lines.stroke({ width: 1.6, color: look.trim, join: "round" });
      }
    }
    glow.alpha = 0;
    g.addChild(glow, lines);
    return { g, show: (state) => void (glow.alpha = (state?.glow ?? 0) * 0.85), night };
  }
  if (look.shape === "plate") {
    // Two rows of bolted tiles, one lapping the other, stood off the hull on struts.
    for (const a of [-15, 15]) line(base, [0, a], [8, a]);
    base.stroke({ width: 3, color: look.trim });
    for (const [from, breaks] of [[7, [-23, -8, 8, 23]], [15.5, [-23, -15, 0, 15, 23]]] as const) {
      for (let i = 0; i + 1 < breaks.length; i++) {
        const [a, b] = [breaks[i]!, breaks[i + 1]!];
        shadowed(base, [...spot(hardpoint, from, a), ...spot(hardpoint, from + 9.5, a), ...spot(hardpoint, from + 9.5, b), ...spot(hardpoint, from, b)]).fill(i % 2 ? blend(look.body, hardware.blanket, 0.35) : look.body).stroke(EDGE);
        if (!far) for (const at of [a + 2.6, b - 2.6]) disc(base, ...spot(hardpoint, from + 4.75, at), 0.9);
        if (!far) base.fill(INK);
      }
    }
    return still;
  }
  if (look.style === "array") {
    // A flat array: a tile of small antennas, square to its mast.
    mount(NEAR + 4);
    shadowed(base, outwardRect(hardpoint, NEAR + 3, 32, 36)).fill(look.body).stroke(EDGE);
    if (!far) for (const d of [17, 24, 31, 38]) for (const a of [-12, -4, 4, 12]) disc(base, ...spot(hardpoint, d, a), 2.2);
    if (!far) base.fill(look.trim);
    return still;
  }
  // A dish on a mast, its feed held over the middle on three struts.
  const dish = (out: number, r: number) => {
    const c = spot(hardpoint, out, 0);
    disc(base, c[0] + SHADOW[0], c[1] + SHADOW[1], r).fill({ color: INK, alpha: 0.28 });
    disc(base, ...c, r).fill(look.body).stroke(EDGE);
    // Its hollow, lit from the top left.
    disc(base, c[0] - r * 0.06, c[1] - r * 0.06, r * 0.8).fill(hardware.blanketShade);
    disc(base, c[0] + r * 0.08, c[1] + r * 0.08, r * 0.68).fill(look.body);
    for (let i = 0; i < 3; i++) {
      const angle = (i * 2 * Math.PI) / 3 + 0.5;
      base.moveTo(...c).lineTo(c[0] + Math.cos(angle) * r * 0.94, c[1] + Math.sin(angle) * r * 0.94);
    }
    base.stroke({ width: 1.3, color: look.trim });
    disc(base, ...c, r * 0.2).fill(look.trim).stroke(FINE);
  };
  if (look.style === "wide") {
    mount(NEAR + 4);
    if (partner) {
      // Its receiver, on the second hardpoint, with a cable back along the hull.
      base.moveTo(...spot(hardpoint, 1, 0)).lineTo(...spot(partner, 1, 0)).stroke({ width: 2, color: hardware.steel });
      mount(NEAR + 1, partner);
      shadowed(base, outwardRect(partner, NEAR, 26, 30)).fill(hardware.grey).stroke(EDGE);
      if (!far) for (const d of [16, 22, 28]) line(base, [d, -10], [d, 10], partner);
      if (!far) base.stroke({ width: 1.8, color: hardware.steel });
    }
    dish(30.5, 21.5);
    return still;
  }
  mount(NEAR + 6);
  dish(28, 15);
  return still;
}
