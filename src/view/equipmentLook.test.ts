// How equipment looks (#107): shape and colour from its primary role, the same
// colours as before roles.
import { describe, expect, it } from "vitest";
import { EQUIPMENT_TYPES, type EquipmentTypeId } from "../sim";
import { equipmentLook, hardwareLook } from "./equipmentLook";
import { network, reserved } from "./palette";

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
      // The open-data antenna (#202): lime, clear of the warning yellow (R4, #227).
      "open-data-antenna": 0x9fe35a,
      // Grow lights (#237): horticultural violet-pink.
      "grow-lights": 0xe07bd8,
      fabricator: 0x5fb3b3,
      "closed-loop-recycler": network.water,
      "hardened-life-support": network.air,
      // The Exercise kit (#254): a pale sand.
      "exercise-kit": 0xd9c9b0,
      // The Deep-space dish (#256): an antenna, bigger.
      "deep-space-dish": 0xdcc2ff,
    });
    expect(equipmentLook("open-data-antenna").shape).toBe("dish");
    expect(equipmentLook("shielding").shape).toBe("plate");
  });
});

describe("equipment as hardware", () => {
  it("each piece can be told from the others that do another job, or do it another way (#270)", () => {
    const look = (id: EquipmentTypeId) => `${hardwareLook(id).shape} ${hardwareLook(id).style ?? ""}`;
    const framed = (id: EquipmentTypeId) => hardwareLook(id).improved === true;
    const outside: EquipmentTypeId[] = ["solar-panel", "roll-out-solar", "radiator", "deployable-radiator", "antenna", "open-data-antenna", "deep-space-dish", "shielding"];
    expect(new Set(outside.map(look)).size).toBe(outside.length);
    const inside: EquipmentTypeId[] = ["battery", "oxygen-generator", "water-recycler", "lab-rack", "data-storage", "exercise-kit", "fabricator", "grow-lights"];
    expect(new Set(inside.map(look)).size).toBe(inside.length);
    // Better versions of one job share its face, framed (#333).
    for (const [better, first] of [["closed-loop-recycler", "water-recycler"], ["hardened-life-support", "oxygen-generator"]] as const) {
      expect(look(better)).toBe(look(first));
      expect([framed(better), framed(first)]).toEqual([true, false]);
    }
  });
});

/** A colour's hue in degrees and its saturation, 0 to 1. */
function hueOf(colour: number): { hue: number; saturation: number } {
  const [r, g, b] = [(colour >> 16) & 255, (colour >> 8) & 255, colour & 255].map((c) => c / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return { hue: 0, saturation: 0 };
  const hue = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { hue: (hue * 60 + 360) % 360, saturation: max === 0 ? 0 : d / max };
}

describe("equipment colours keep clear of warnings (R4, #227)", () => {
  it("no coloured piece sits within 20° of hue of the warning yellow or the danger red", () => {
    const near = (Object.keys(EQUIPMENT_TYPES) as EquipmentTypeId[]).filter((id) => {
      const { hue, saturation } = hueOf(equipmentLook(id).colour);
      if (saturation < 0.25) return false;
      return reserved.warnings.some((w) => {
        const apart = Math.abs(hue - hueOf(w).hue);
        return Math.min(apart, 360 - apart) < 20;
      });
    });
    expect(near).toEqual([]);
  });
});
