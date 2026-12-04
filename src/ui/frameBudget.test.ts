import { describe, expect, it } from "vitest";
import { advance, createStation } from "../sim";
import { runTicks } from "./frameBudget";

describe("running ticks within a frame's budget (#188)", () => {
  it("runs every tick wanted while the budget lasts", () => {
    const s = createStation();
    const r = runTicks(s, 5, 8, () => 0);
    expect(r.ran).toBe(5);
    expect(r.station).toEqual(advance(s, 5));
  });

  it("stops once the budget is spent, leaving the rest for the next frame, and runs at least one", () => {
    let clock = 0;
    // Each reading of the clock is 3 ms on: the budget of 8 lasts three ticks.
    const now = () => (clock += 3) - 3;
    const r = runTicks(createStation(), 10, 8, now);
    expect(r.ran).toBe(3);
    clock = 0;
    expect(runTicks(createStation(), 10, 0, now).ran).toBe(1);
  });

  it("comes to the same station whatever the frames: ticks split across frames or run at once", () => {
    const s = createStation();
    let split = s;
    for (const n of [1, 3, 2, 4]) split = runTicks(split, n, 8, () => 0).station;
    expect(split).toEqual(advance(s, 10));
  });
});
