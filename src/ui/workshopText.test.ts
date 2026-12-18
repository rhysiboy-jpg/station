import { describe, expect, it } from "vitest";
import { workshopLines } from "./workshopText";

describe("the Workshop in words (#239)", () => {
  it("says what it's making and how long its ore lasts", () => {
    expect(workshopLines({ making: true, sparesPerOrbit: 5, ore: 40, oreOrbits: 8 })).toEqual({ state: "Making spare parts: 5 kg an orbit", ore: "40 kg in the hold, about 8 orbits of work" });
  });

  it("says why it has stopped", () => {
    const r = workshopLines({ making: false, why: "nobody is in it: move a crew member in", sparesPerOrbit: 5, ore: 0, oreOrbits: 0 });
    expect(r).toEqual({ state: "Stopped: nobody is in it: move a crew member in", ore: "None in the hold" });
  });
});
