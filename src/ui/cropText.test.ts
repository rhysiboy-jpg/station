// A Greenhouse's crop in words (#237).
import { describe, expect, it } from "vitest";
import { cropLines } from "./cropText";

describe("a Greenhouse's crop in the inspector", () => {
  it("says how far a crop has grown, when food comes, and why it has stopped", () => {
    expect(cropLines({ state: "growing", orbitsToFood: 2.5, foodPerOrbit: 0.23, progress: 0.375 })).toEqual({
      state: "Growing: 37%, first food in 2.5 orbits",
      food: "0.23 kg of food an orbit, enough for about 2 crew",
    });
    expect(cropLines({ state: "harvesting", orbitsToFood: 1, foodPerOrbit: 0.23, progress: 1 }).state).toBe("Grown: next food in 1 orbit");
    expect(cropLines({ state: "stopped", why: "there's no water on its water network", orbitsToFood: 3, foodPerOrbit: 0.23, progress: 0.25, orbitsToDie: 0.42 })).toMatchObject({
      state: "Not growing: there's no water on its water network",
      warn: "The crop dies in 0.4 orbits unless it gets power and water.",
    });
    expect(cropLines({ state: "stopped", why: "it isn't hooked up yet", orbitsToFood: 4, foodPerOrbit: 0.23, progress: 0 }).warn).toBeUndefined();
  });
});
