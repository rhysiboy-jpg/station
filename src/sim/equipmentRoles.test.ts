// Equipment known by its role (#107), worked out from its figures. Content
// rule: every piece of equipment does at least one thing.
import { describe, expect, it } from "vitest";
import { EQUIPMENT_TYPES, primaryRole, rolesOf, type EquipmentType, type EquipmentTypeId } from "./index";

const ids = Object.keys(EQUIPMENT_TYPES) as EquipmentTypeId[];

describe("equipment roles", () => {
  it.each(ids)("%s does at least one thing", (id) => {
    expect(rolesOf(EQUIPMENT_TYPES[id]).length).toBeGreaterThan(0);
  });

  it("are what each piece of equipment's figures say", () => {
    expect(Object.fromEntries(ids.map((id) => [id, rolesOf(EQUIPMENT_TYPES[id])]))).toEqual({
      "solar-panel": ["makes-power"],
      radiator: ["rejects-heat"],
      antenna: ["sends-data"],
      battery: ["stores-power"],
      "oxygen-generator": ["makes-air"],
      "water-recycler": ["recycles-water"],
      "lab-rack": ["makes-data"],
      "data-storage": ["stores-data"],
      "roll-out-solar": ["makes-power"],
      "deployable-radiator": ["rejects-heat"],
      shielding: ["protects"],
      "open-data-antenna": ["answers-disinformation"],
      "grow-lights": ["grows-food"],
      fabricator: ["makes-spares"],
      "closed-loop-recycler": ["recycles-water"],
      "hardened-life-support": ["makes-air"],
      "exercise-kit": ["keeps-fit"],
      "deep-space-dish": ["sends-data"],
    });
  });

  it("come from the figures alone: new equipment with sunlight power makes power, and the first role is primary", () => {
    const hybrid: EquipmentType = { name: "Sun dish", short: "SD", does: "Tests.", mount: "external", draw: 0, priority: 1, solar: 1, downlinkPerHour: 1 };
    expect(rolesOf(hybrid)).toEqual(["makes-power", "sends-data"]);
    expect(primaryRole("radiator")).toBe("rejects-heat");
  });
});
