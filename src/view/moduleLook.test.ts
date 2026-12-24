// How modules look as hardware (#268): from their kind, size, role and ports.
import { describe, expect, it } from "vitest";
import { isSpacecraft, MODULE_TYPES, type ModuleTypeId } from "../sim";
import { moduleLook } from "./moduleLook";
import { colourDistance, hardware } from "./palette";

const modules = Object.keys(MODULE_TYPES) as ModuleTypeId[];

describe("module looks (#268)", () => {
  it("each kind has its own details", () => {
    expect(moduleLook("habitat").details).toEqual(expect.arrayContaining(["windows", "bunks", "food-station"]));
    expect(moduleLook("lab").details).toContain("glovebox");
    expect(moduleLook("control-centre").details).toContain("rack-bay");
    expect(moduleLook("life-support").details).toEqual(expect.arrayContaining(["tanks", "pipes"]));
    expect(moduleLook("greenhouse").details).toContain("planters");
    expect(moduleLook("workshop").details).toContain("workbench");
    expect(moduleLook("spaceport").details).toContain("arrivals");
    expect(moduleLook("airlock").details).toContain("outer-hatch");
    expect(moduleLook("corridor").details).toContain("handrails");
    expect(moduleLook("spin-hub").details).toContain("bearing");
  });

  it("a spacecraft is a closed hull: nothing inside it shows (#271)", () => {
    for (const id of modules.filter(isSpacecraft)) expect(moduleLook(id), id).toMatchObject({ silhouette: "craft", details: [] });
  });

  it("each kind has its own silhouette", () => {
    expect(moduleLook("truss").silhouette).toBe("lattice");
    expect(moduleLook("centrifuge-ring").silhouette).toBe("rim");
    expect(moduleLook("expandable").silhouette).toBe("expandable");
    expect(moduleLook("control-centre").silhouette).toBe("cabinet");
    expect(moduleLook("crew-vehicle").silhouette).toBe("craft");
    expect(moduleLook("habitat").silhouette).toBe("hull");
  });

  it("pressurised hulls are thermal blanket; structure is grey; frames and crates dark steel", () => {
    for (const id of modules) {
      const look = moduleLook(id);
      if (["hull", "expandable", "rim"].includes(look.silhouette)) expect(look.colours.hull, id).toBe(hardware.blanket);
    }
    expect(moduleLook("truss").colours.hull).toBe(hardware.grey);
    expect(moduleLook("control-centre").colours.hull).toBe(hardware.steel);
  });

  it("a Greenhouse is lit by its grow lights, and modules with beds have lit windows", () => {
    expect(moduleLook("greenhouse").colours.glow).toBe(hardware.growGlow);
    expect(moduleLook("habitat").colours.glow).toBe(hardware.windowLight);
    expect(moduleLook("truss").colours.glow).toBeUndefined();
  });

  it("comes from the module's data: a new module with beds gets windows, with no change here", () => {
    const ids = modules.filter((id) => MODULE_TYPES[id].beds > 0);
    expect(ids.length).toBeGreaterThan(1);
    for (const id of ids) expect(moduleLook(id).details, id).toContain("windows");
  });

  it("each kind of room has a floor colour, and any two can be told apart (#329)", () => {
    const rooms = new Map<number, ModuleTypeId>();
    for (const id of modules) {
      const { silhouette, colours } = moduleLook(id);
      expect(colours.room !== undefined, id).toBe(["hull", "expandable", "rim"].includes(silhouette));
      if (colours.room !== undefined) rooms.set(colours.room, id);
    }
    expect(rooms.size).toBe(9);
    for (const [a, one] of rooms) for (const [b, other] of rooms) if (a !== b) expect(colourDistance(a, b), `${one} and ${other}`).toBeGreaterThanOrEqual(40);
  });

  it("ways through are grey, so the working rooms stand out, and the ring is a home like a Habitat (#329)", () => {
    for (const id of ["core-node", "docking-hub", "docking-node", "corridor", "spin-hub"] as const) expect(moduleLook(id).colours.room, id).toBe(hardware.roomPlain);
    expect(moduleLook("centrifuge-ring").colours.room).toBe(moduleLook("habitat").colours.room);
  });
});
