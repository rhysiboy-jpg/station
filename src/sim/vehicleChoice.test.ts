// Picking the cheapest launch vehicle that can carry a manifest (#126).
import { describe, expect, it } from "vitest";
import { cheapestVehicle, createCampaign, isPayload, MODULE_TYPES, type ModuleTypeId, vehicleCannotCarry, vehiclePrice, LAUNCH_VEHICLES, type CampaignState, type LaunchVehicleId, type Manifest } from "./index";

const manifest = (fields: Partial<Manifest>): Manifest => ({ equipment: {}, food: 0, water: 0, ...fields });

describe("the cheapest vehicle that fits", () => {
  it("equipment and supplies only: the light cargo vehicle, or the medium one when it's too heavy for the light", () => {
    expect(cheapestVehicle(manifest({ equipment: { battery: 1 }, food: 100 }))).toEqual({ ok: true, vehicle: "light-cargo" });
    expect(cheapestVehicle(manifest({ food: 4000 }))).toEqual({ ok: true, vehicle: "medium-cargo" });
  });

  it("crew: the crew spacecraft", () => {
    expect(cheapestVehicle(manifest({ crew: 2 }))).toEqual({ ok: true, vehicle: "crew-carrier" });
    expect(cheapestVehicle(manifest({ crew: 2, food: 100 }))).toEqual({ ok: true, vehicle: "crew-carrier" });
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
    expect(vehicleCannotCarry("crew-carrier", manifest({ crew: 5 }))?.message).toBe("A crew vehicle seats 4.");
    expect(vehicleCannotCarry("crew-carrier", manifest({ food: 10 }))?.message).toBe("A crew vehicle flies with crew aboard.");
    expect(vehicleCannotCarry("light-cargo", manifest({ food: 3500 }))?.reason).toBe("too-heavy");
    expect(vehicleCannotCarry("module-carrier", lab)).toBeNull();
  });
});

describe("the cheapest vehicle the player can fly (#223)", () => {
  const start = createCampaign(1).campaign as CampaignState;
  // The Escalation grounds the Aster bloc's vehicles: the medium cargo vehicle.
  const escalating: CampaignState = { ...start, escalation: { bloc: "aster", at: 0, length: 10_000, began: true } };

  it("never picks a vehicle the Escalation grounds", () => {
    expect(LAUNCH_VEHICLES["medium-cargo"].maker).toBe("aster");
    expect(cheapestVehicle(manifest({ food: 4000 }), escalating)).toEqual({ ok: true, vehicle: "module-carrier" });
  });

  it("says so when only a grounded vehicle could carry it", () => {
    const talon: CampaignState = { ...escalating, escalation: { bloc: "talon", at: 0, length: 10_000, began: true } };
    expect(cheapestVehicle(manifest({ module: "lab" }), talon)).toEqual({ ok: false, reason: "nothing-fits", message: "Only the module carrier can carry that, and the Escalation grounds it." });
  });

  it("sorts by the price the player pays, not the list price", () => {
    const ids = Object.keys(LAUNCH_VEHICLES) as LaunchVehicleId[];
    for (const c of [start, escalating]) {
      const pick = cheapestVehicle(manifest({ food: 100 }), c);
      if (!pick.ok) throw new Error("nothing picked");
      const fits = ids.filter((id) => vehicleCannotCarry(id, manifest({ food: 100 })) === null && !(c.escalation && LAUNCH_VEHICLES[id].maker === c.escalation.bloc));
      expect(vehiclePrice(pick.vehicle, c)).toBe(Math.min(...fits.map((id) => vehiclePrice(id, c))));
    }
  });
});

describe("payloads (#223)", () => {
  it("both sizes of Visiting payload read as payloads, and nothing else does", () => {
    const payloads = (Object.keys(MODULE_TYPES) as ModuleTypeId[]).filter(isPayload);
    expect(payloads.sort()).toEqual(["large-payload", "payload"]);
  });
});
