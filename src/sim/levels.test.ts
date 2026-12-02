// Each Resource judged once (#105): the sim's judgements at their thresholds.
// That the warnings, status lines and overlays agree is tested in the UI
// (src/ui/levels.test.ts), since it reads the view.
import { describe, expect, it } from "vitest";
import { airLevel, co2Level, foodLevel, o2Level, powerLevel, temperatureLevel, waterLevel } from "./index";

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
