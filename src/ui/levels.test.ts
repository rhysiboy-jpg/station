// Each Resource judged once (#105): the warnings, the status lines and the
// overlays agreeing on a station, and the overlay keys from one table. The
// judgements' own thresholds are tested in the sim (src/sim/levels.test.ts).
import { describe, expect, it } from "vitest";
import { createCampaign, stationReadings, type Station } from "../sim";
import { overlayFor, overlayKey, OVERLAYS } from "../view/overlays";
import { levelColour, palette } from "../view/palette";
import { statusLines } from "./statusLines";

describe("the warnings, status lines and overlays agree", () => {
  const CLASS = { ok: "good", yellow: "warn", red: "bad" } as const;
  /** The starting campaign with the habitat warm and the water low. */
  const troubled = (): Station => {
    const s = createCampaign(1);
    const habitat = s.modules.find((m) => m.type === "habitat");
    if (!habitat) throw new Error("no habitat");
    // Tanks start full unless set: about a tenth left in every one.
    const tanks = stationReadings(s).lifeSupport.water.networks.flatMap((n) => n.moduleIds);
    const low = Object.fromEntries(tanks.map((id) => [id, 0]));
    low[habitat.id] = 1;
    return { ...s, temperature: { ...s.temperature, [habitat.id]: 29 }, water: low };
  };

  it("on a warm habitat", () => {
    const s = troubled();
    const habitat = s.modules.find((m) => m.type === "habitat")?.id ?? 0;
    const warning = stationReadings(s).failure.warnings.find((w) => w.moduleId === habitat && w.condition === "temperature");
    expect(warning?.level).toBe("yellow");
    expect(statusLines(s)["heat-worst"]?.className).toBe(CLASS.yellow);
    expect(overlayFor("heat", s).modules[habitat]?.tint).toBe(levelColour("yellow", palette.heat));
  });

  it("on low water", () => {
    const s = troubled();
    const crewed = s.modules.find((m) => m.type === "habitat")?.id ?? 0;
    const warning = stationReadings(s).failure.warnings.find((w) => w.moduleId === crewed && w.condition === "water");
    expect(warning?.level).toBe("yellow");
    expect(statusLines(s)["water-total"]?.className).toBe(CLASS.yellow);
    expect(overlayFor("water", s).modules[crewed]?.tint).toBe(levelColour("yellow", palette.water));
  });
});

describe("overlay keys", () => {
  it("come from one table, as the player sees them", () => {
    expect(overlayKey("power")).toBe("P");
    expect(OVERLAYS.map((o) => o.key.toUpperCase())).toEqual(["P", "H", "O", "U", "T", "B", "E"]);
  });
});
