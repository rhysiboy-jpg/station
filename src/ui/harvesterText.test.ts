// The Harvester in words (#238).
import { describe, expect, it } from "vitest";
import { harvesterLine } from "./harvesterText";

describe("the Harvester's line in Launches", () => {
  it("counts down to its next visit, and warns when no docking port is free", () => {
    expect(harvesterLine({ nextInOrbits: 2.5, portsFree: 1, delivered: 1 })).toEqual({ text: "Next visit in 2.5 orbits · 1 delivery so far" });
    expect(harvesterLine({ nextInOrbits: 1, portsFree: 0, delivered: 0 }).warn).toBe("No docking port is free now: keep one free for its visit.");
  });

  it("says how long it waits once it's here", () => {
    expect(harvesterLine({ nextInOrbits: 6, waitingOrbits: 0.5, portsFree: 0, delivered: 2 })).toEqual({
      text: "Waiting to dock: it leaves in 0.5 orbits if it isn't docked",
      warn: "No docking port is free: free one, or it leaves with its water and ore.",
    });
  });
});
