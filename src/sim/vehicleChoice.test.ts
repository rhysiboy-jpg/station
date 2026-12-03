// Picking the cheapest launch vehicle that can carry a manifest (#126).
import { describe, expect, it } from "vitest";
import { cheapestVehicle, vehicleCannotCarry, type Manifest } from "./index";

const manifest = (fields: Partial<Manifest>): Manifest => ({ equipment: {}, food: 0, water: 0, ...fields });

describe("the cheapest vehicle that fits", () => {
  it("equipment and supplies only: the light cargo vehicle, or the medium one when it's too heavy for the light", () => {
    expect(cheapestVehicle(manifest({ equipment: { battery: 1 }, food: 100 }))).toEqual({ ok: true, vehicle: "light-cargo" });
    expect(cheapestVehicle(manifest({ food: 4000 }))).toEqual({ ok: true, vehicle: "medium-cargo" });
  });

  it("crew: the crew capsule", () => {
    expect(cheapestVehicle(manifest({ crew: 2 }))).toEqual({ ok: true, vehicle: "crew-capsule" });
    expect(cheapestVehicle(manifest({ crew: 2, food: 100 }))).toEqual({ ok: true, vehicle: "crew-capsule" });
  });

  it("a module: the module carrier, with equipment too if it fits", () => {
    expect(cheapestVehicle(manifest({ module: "lab" }))).toEqual({ ok: true, vehicle: "module-carrier" });
    expect(cheapestVehicle(manifest({ module: "lab", equipment: { "lab-rack": 2 } }))).toEqual({ ok: true, vehicle: "module-carrier" });
  });

  it("a module with too much besides: nothing fits, and it says why", () => {
    expect(cheapestVehicle(manifest({ module: "lab", food: 20000 }))).toEqual({
      ok: false,
      reason: "nothing-fits",
      message: expect.stringMatching(/^That's \d+ kg: no vehicle that can fly it carries more than 16000 kg\. Split it into two launches\.$/),
    });
  });

  it("crew with too much cargo, or crew and a module: nothing fits, saying why", () => {
    expect(cheapestVehicle(manifest({ crew: 2, food: 400 }))).toMatchObject({ ok: false, reason: "nothing-fits", message: expect.stringContaining("more than 300 kg") });
    expect(cheapestVehicle(manifest({ crew: 2, module: "lab" }))).toEqual({
      ok: false,
      reason: "nothing-fits",
      message: "Crew and a module can't fly on one launch: book them as two.",
    });
  });

  it("an empty launch picks nothing", () => {
    expect(cheapestVehicle(manifest({}))).toMatchObject({ ok: false, reason: "empty-launch" });
  });

  it("says why each vehicle can't carry a manifest", () => {
    const lab = manifest({ module: "lab" });
    expect(vehicleCannotCarry("light-cargo", lab)?.reason).toBe("no-module-room");
    expect(vehicleCannotCarry("crew-capsule", manifest({ crew: 5 }))?.message).toBe("A crew capsule seats 4.");
    expect(vehicleCannotCarry("crew-capsule", manifest({ food: 10 }))?.message).toBe("A crew capsule flies with crew aboard.");
    expect(vehicleCannotCarry("light-cargo", manifest({ food: 3500 }))?.reason).toBe("too-heavy");
    expect(vehicleCannotCarry("module-carrier", lab)).toBeNull();
  });
});
