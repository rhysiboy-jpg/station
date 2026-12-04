// How equipment looks (#107): shape and colour from its primary role, the same
// colours as before roles.
import { describe, expect, it } from "vitest";
import { EQUIPMENT_TYPES, type EquipmentTypeId } from "../sim";
import { equipmentLook } from "./equipmentLook";
import { network } from "./palette";

describe("equipment looks", () => {
  it("are drawn by what they do: solar wings, radiator fins, or a dish", () => {
    expect(equipmentLook("solar-panel").shape).toBe("panel");
    expect(equipmentLook("radiator").shape).toBe("fins");
    expect(equipmentLook("antenna").shape).toBe("dish");
  });

  it("keep the colours they had", () => {
    const colours = Object.fromEntries((Object.keys(EQUIPMENT_TYPES) as EquipmentTypeId[]).map((id) => [id, equipmentLook(id).colour]));
    expect(colours).toEqual({
      "solar-panel": network.power,
      battery: 0x9be9ff,
      radiator: network.heat,
      "oxygen-generator": network.air,
      "water-recycler": network.water,
      "lab-rack": network.data,
      "data-storage": 0xa46cf0,
      antenna: 0xdcc2ff,
      // Prototypes (#148) look like the piece whose job they do.
      "roll-out-solar": network.power,
      "deployable-radiator": network.heat,
      // Shielding (#157) serves no network: hull grey, drawn as a plate.
      shielding: 0xb8c2cf,
      // The open-data antenna (#202): gold, for the public.
      "open-data-antenna": 0xf2c94c,
    });
    expect(equipmentLook("open-data-antenna").shape).toBe("dish");
    expect(equipmentLook("shielding").shape).toBe("plate");
  });
});
