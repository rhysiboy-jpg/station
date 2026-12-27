// How much is drawn at each zoom (#273), and what each level is drawn again for.
import { describe, expect, it } from "vitest";
import { createCampaign, type Station } from "../sim";
import { ZOOM_MAX, ZOOM_MIN } from "../ui/camera";
import { detailAt, FAR_ZOOM, NEAR_ZOOM, type Detail } from "./detail";
import { stationDrawKey } from "./stationView";

describe("the level of detail (#273)", () => {
  it("comes from the zoom alone, all three within the camera's range", () => {
    expect(detailAt(ZOOM_MIN)).toBe("far");
    expect(detailAt(FAR_ZOOM)).toBe("far");
    expect(detailAt(FAR_ZOOM + 0.01)).toBe("middle");
    expect(detailAt(NEAR_ZOOM - 0.01)).toBe("middle");
    expect(detailAt(NEAR_ZOOM)).toBe("near");
    expect(detailAt(ZOOM_MAX)).toBe("near");
  });
});

describe("the draw key at each level (#273)", () => {
  const s = createCampaign(1);
  const key = (station: Station, detail: Detail, look: "illustrated" | "schematic" = "illustrated") => stationDrawKey(station, { look, detail });
  const habitat = s.modules.find((m) => m.type === "habitat")!.id;
  const changed = (change: Partial<Station["modules"][number]>): Station => ({ ...s, modules: s.modules.map((m) => (m.id === habitat ? { ...m, ...change } : m)) });

  it("differs between levels, but not for the schematic, which is the same at any zoom", () => {
    expect(new Set([key(s, "far"), key(s, "middle"), key(s, "near")]).size).toBe(3);
    expect(key(s, "far", "schematic")).toBe(key(s, "near", "schematic"));
  });

  it("far out, racks changing inside draw nothing again, and closer in they do; crew moving never does (#384)", () => {
    const moved = changed({ crew: 0 });
    const racked = changed({ slots: ["data-storage", null, null, null] });
    const broken = { ...s, damaged: [`${habitat}:s0`] };
    for (const detail of ["far", "middle", "near"] as const) expect(key(moved, detail)).toBe(key(s, detail));
    for (const after of [racked, broken]) {
      expect(key(after, "far")).toBe(key(s, "far"));
      expect(key(after, "middle")).not.toBe(key(s, "middle"));
      expect(key(after, "near")).not.toBe(key(s, "near"));
    }
  });

  it("at every level, what shows outside draws it again: equipment, damage, fire, a burnt-out module", () => {
    const outside = [
      changed({ hardpoints: ["antenna", null] }),
      { ...s, damaged: [`${habitat}:0`] },
      { ...s, burntOut: [habitat] },
      { ...s, fires: [{ moduleId: habitat, size: "small" as const, since: 0 }] },
    ];
    for (const after of outside) for (const level of ["far", "middle", "near"] as const) expect(key(after, level)).not.toBe(key(s, level));
  });
});
