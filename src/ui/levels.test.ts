// Each Resource judged once (#105): the sim's judgements at their thresholds,
// and the warnings, the status lines and the overlays agreeing on a station.
import { describe, expect, it } from "vitest";
import {
  airLevel,
  co2Level,
  createCampaign,
  foodLevel,
  o2Level,
  powerLevel,
  stationReadings,
  temperatureLevel,
  waterLevel,
  type Station,
} from "../sim";
import { overlayFor, overlayKey, OVERLAYS } from "../view/overlays";
import { levelColour, palette } from "../view/palette";
import { statusLines } from "./statusLines";

describe("judging each resource", () => {
  it("temperature: yellow from 27 °C, red from 32 °C", () => {
    expect([26.9, 27, 31.9, 32].map(temperatureLevel)).toEqual(["ok", "yellow", "yellow", "red"]);
  });

  it("air: oxygen too low, carbon dioxide too high, and the worse of the two", () => {
    expect([19.5, 19.4, 16.9].map(o2Level)).toEqual(["ok", "yellow", "red"]);
    expect([0.52, 0.53, 1.0].map(co2Level)).toEqual(["ok", "yellow", "red"]);
    expect(airLevel({ o2: 21, co2: 0.6 })).toBe("yellow");
    expect(airLevel({ o2: 16, co2: 0.6 })).toBe("red");
  });

  it("water: red when empty, yellow under a quarter full", () => {
    expect([waterLevel(0, 100), waterLevel(24, 100), waterLevel(25, 100), waterLevel(0, 0)]).toEqual(["red", "yellow", "ok", "red"]);
  });

  it("food: red when gone, yellow with under 10 orbits left", () => {
    expect([foodLevel(0, 2), foodLevel(19, 2), foodLevel(20, 2)]).toEqual(["red", "yellow", "ok"]);
  });

  it("power: red without it, yellow while some is shed", () => {
    expect(powerLevel({ powered: false, draw: 0, demand: 1 })).toBe("red");
    expect(powerLevel({ powered: true, draw: 0.5, demand: 1 })).toBe("yellow");
    expect(powerLevel({ powered: true, draw: 1, demand: 1 })).toBe("ok");
  });
});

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
    expect(OVERLAYS.map((o) => o.key.toUpperCase())).toEqual(["P", "H", "O", "U", "T", "B"]);
  });
});
