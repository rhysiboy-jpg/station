import { describe, expect, it } from "vitest";
import { createCampaign, type PlacedModule, stationReadings, TICKS_PER_ORBIT, type Station } from "../sim";
import { DAY_DIM } from "./backdrop";
import { damageLook } from "./damageLook";
import { equipmentStates } from "./equipmentState";
import { cropped, framed, portraitBackdrop, portraitOf, PORTRAIT_ZOOM_MAX, STILL_ZOOM_MIN } from "./portrait";
import { drawStation } from "./stationView";

const start = createCampaign(1);
/** In Eclipse, burning, leaking and struck, with something still on its way in. */
const inTrouble: Station = {
  ...start,
  tick: 5 * TICKS_PER_ORBIT + 1100,
  modules: start.modules.map((m, i): PlacedModule => (i === 1 ? { ...m, attachment: { stage: "docking", until: 7000 } } : m)),
  fires: [{ moduleId: start.modules[2]!.id, size: "large", since: 0 }],
  leaks: [{ moduleId: start.modules[2]!.id, size: "large", found: true, side: "north" }],
  damaged: ["1:h0"],
};

describe("the station's portrait (#356)", () => {
  it("shows it whole, in good order and in the light, and leaves the game's own as it was", () => {
    const before = JSON.stringify(inTrouble);
    const shown = portraitOf(inTrouble);
    expect(JSON.stringify(inTrouble)).toBe(before);
    expect(shown.modules.map((m) => m.id)).toEqual(inTrouble.modules.map((m) => m.id));
    expect(shown.modules.every((m) => m.attachment === undefined)).toBe(true);
    expect(damageLook(shown)).toMatchObject({ vents: [], scorches: [] });
    // Its panels face the sun, and what they power is lit.
    const panels = Object.values(equipmentStates(shown, 0)).flatMap((s) => s.panel ?? []);
    expect(panels.length).toBeGreaterThan(0);
    for (const panel of panels) expect(panel).toEqual({ face: 1, lit: 1 });
    expect(stationReadings(shown).power.production).toBeGreaterThan(0);
  });

  // From far out, which needs no browser to draw in.
  it("has no badges", () => {
    const labels = (portrait: boolean) => {
      const found: string[] = [];
      const look = (c: { label: string; children: { label: string; children: never[] }[] }): void => {
        found.push(c.label);
        c.children.forEach((child) => look(child as never));
      };
      look(drawStation(portraitOf(inTrouble), { look: "illustrated", portrait, detail: "far", labels: false }).layer as never);
      return found;
    };
    expect(labels(false)).toContain("Badge");
    expect(labels(true)).not.toContain("Badge");
  });

  it("has Earth below in daylight, wherever the station was left and however far it drifts", () => {
    for (const orbit of ["LEO", "GEO"] as const) {
      for (const drifted of [0, 0.3, 0.7, 5.95]) {
        expect(portraitBackdrop(orbit, 1100, drifted)).toMatchObject({ orbit, night: 0, terminator: null, cityLights: false, dim: DAY_DIM });
      }
      expect(portraitBackdrop(orbit, 600, 0.25).orbits).toBeCloseTo(0.75);
    }
    expect(portraitBackdrop("LEO", 1100, 0).starlight).toBe(0);
  });

  it("fits in the middle of its room, whole, and never too close", () => {
    const room = { left: 500, top: 50, right: 1300, bottom: 750 };
    // Tall: as high as the room.
    const tall = framed({ left: -100, top: -700, right: 100, bottom: 700 }, room);
    expect(tall).toEqual({ zoom: 0.5, x: 900, y: 400 });
    // Wide, and off to one side of its own (0, 0).
    const wide = framed({ left: 0, top: 0, right: 1600, bottom: 200 }, room);
    expect(wide).toEqual({ zoom: 0.5, x: 500, y: 350 });
    expect(framed({ left: 0, top: 0, right: 64, bottom: 64 }, room).zoom).toBe(PORTRAIT_ZOOM_MAX);
    // A window with no room to speak of doesn't turn it inside out.
    expect(framed({ left: 0, top: 0, right: 64, bottom: 64 }, { left: 500, top: 0, right: 400, bottom: 0 }).zoom).toBeGreaterThan(0);
  });

  it("fills a card's picture, big enough to make out, whatever its shape", () => {
    // A small station whole, in the middle.
    expect(cropped({ left: -100, top: -50, right: 100, bottom: 50 }, 500, 200)).toEqual({ zoom: PORTRAIT_ZOOM_MAX, x: 250, y: 100 });
    // One that just needs shrinking a little keeps some room round it.
    const some = cropped({ left: 0, top: 0, right: 200, bottom: 250 }, 500, 200);
    expect(some.zoom).toBeCloseTo((200 * 0.88) / 250);
    // A great tall one is cut off above and below, its middle in the middle.
    expect(cropped({ left: 0, top: -2000, right: 400, bottom: 1000 }, 500, 200)).toEqual({ zoom: STILL_ZOOM_MIN, x: 150, y: 350 });
  });
});
