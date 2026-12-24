// The attitude pop-up's preview (#157), worked out without a page: each choice
// shades the station's modules by how exposed they'd be.
import { describe, expect, it } from "vitest";
import { applyCommand, createStation, type Station } from "../sim";
import { attitudePreview, previewSvg } from "./attitudePopup";

// Core node (1); habitat (2) below it; life support (3) below the habitat's east half.
function built(): Station {
  let s = createStation();
  for (const c of [
    { type: "place", module: "habitat", position: { x: 0, y: 1 }, rotation: 0 },
    { type: "place", module: "life-support", position: { x: 1, y: 4 }, rotation: 0 },
  ] as const) {
    const r = applyCommand(s, c);
    if (!r.ok) throw new Error(r.message);
    s = r.station;
  }
  return s;
}

describe("the attitude preview", () => {
  it("shades every cell of each module by its exposure", () => {
    const p = attitudePreview(built(), "south");
    expect(p.cells).toHaveLength(1 + 6 + 2);
    expect(p.cells.find((c) => c.x === 0 && c.y === 0)?.exposure).toBe("flank");
    expect(p.cells.find((c) => c.x === 1 && c.y === 5)?.exposure).toBe("front");
    expect(p.counts).toEqual({ front: 2, flank: 1, rear: 0, covered: 0 });
    expect(p.summary).toBe("2 modules face debris head-on, 1 from the side.");
  });

  it("reads right for one module (#321)", () => {
    const one = attitudePreview({ ...built(), modules: built().modules.slice(0, 1) }, "south");
    expect(one.summary).toBe("1 module faces debris head-on.");
  });

  it("changes with the side chosen", () => {
    // North forward: only the core node's north face is head-on... and the habitat's beside it.
    const north = attitudePreview(built(), "north");
    expect(north.counts.front).toBe(2);
    expect(north.cells.find((c) => c.x === 1 && c.y === 5)?.exposure).toBe("flank");
  });

  it("draws a plan with a square per cell and an arrow", () => {
    const svg = previewSvg(attitudePreview(built(), "east"));
    expect(svg.match(/<rect /g)).toHaveLength(9);
    expect(svg).toContain('class="exposure-front"');
    expect(svg).toContain('class="attitude-arrow"');
  });
});
