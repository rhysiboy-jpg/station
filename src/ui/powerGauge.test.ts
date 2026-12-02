// The Power chip's charge bar and the shedding floors' labels (#119).
import { describe, expect, it } from "vitest";
import { floorLabels, powerGauge } from "./powerGauge";

const battery = (stored: number, capacity = 10) => ({ stored, capacity });

describe("the Power chip's charge bar", () => {
  it("fills to the charge, green while nothing is shed", () => {
    expect(powerGauge(battery(8))).toMatchObject({ charge: 0.8, level: "good", shed: 0 });
  });

  it("turns yellow as the first tiers are shed, red once life support is", () => {
    expect(powerGauge(battery(4))).toMatchObject({ level: "warn", shed: 1 });
    expect(powerGauge(battery(2))).toMatchObject({ level: "warn", shed: 2 });
    expect(powerGauge(battery(1))).toMatchObject({ level: "bad", shed: 3 });
  });

  it("says what is off in its title", () => {
    expect(powerGauge(battery(8)).title).toBe("Batteries at 80%: nothing shed.");
    expect(powerGauge(battery(2)).title).toBe("Batteries at 20%: science and comms, cooling off.");
  });

  it("has no bar without batteries", () => {
    expect(powerGauge(battery(0, 0))).toMatchObject({ charge: null, level: "good", shed: 0, title: "No batteries." });
  });
});

describe("the shedding floors, labelled", () => {
  it("lists each floor, highest first, with what goes off below it", () => {
    expect(floorLabels()).toEqual([
      { at: 0.5, text: "Below 50%: science and comms off" },
      { at: 0.3, text: "Below 30%: cooling off" },
      { at: 0.15, text: "Below 15%: water off" },
    ]);
  });
});
