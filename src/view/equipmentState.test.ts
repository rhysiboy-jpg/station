// Equipment as hardware in the Illustrated look (#269): its state follows the
// station's readings: panels dark in Eclipse, radiators brighter with more
// heat, lab racks blinking only while they work.
import { describe, expect, it } from "vitest";
import { applyCommand, createStation, dayTicks, EQUIPMENT_TYPES, heatOf, TICKS_PER_ORBIT, type Command, type EquipmentTypeId, type Station } from "../sim";
import { backdropOf } from "./backdrop";
import { blinkOn, hardwareLook, panelState, radiatorGlow } from "./equipmentLook";
import { equipmentStates, mountId } from "./equipmentState";
import { colourDistance, LOOK_DISTANCE, reservedColours } from "./palette";

const run = (station: Station, ...commands: Command[]) =>
  commands.reduce((s, c) => {
    const r = applyCommand(s, c);
    if (!r.ok) throw new Error(r.message);
    return r.station;
  }, station);
const slot = (moduleId: number, index: number, equipment: EquipmentTypeId): Command => ({ type: "fit", moduleId, mount: { kind: "slot", index }, equipment });
const onTruss = (index: number, equipment: EquipmentTypeId): Command => ({ type: "fit", moduleId: 2, mount: { kind: "hardpoint", index }, equipment });

// Core node (1); a truss (2) east with two solar panels and a radiator; a lab (3) north with four lab racks and two more radiators; a habitat (4) for beds.
const base: Command[] = [
  { type: "place", module: "truss", position: { x: 1, y: 0 }, rotation: 90 },
  onTruss(0, "solar-panel"),
  onTruss(1, "solar-panel"),
  onTruss(3, "radiator"),
  { type: "place", module: "lab", position: { x: -1, y: -2 }, rotation: 180 },
  ...[0, 1, 2, 3].map((i) => slot(3, i, "lab-rack")),
  { type: "place", module: "habitat", position: { x: 0, y: 1 }, rotation: 0 },
  { type: "fit", moduleId: 3, mount: { kind: "hardpoint", index: 0 }, equipment: "radiator" },
  { type: "fit", moduleId: 3, mount: { kind: "hardpoint", index: 1 }, equipment: "radiator" },
];
const lab = (crew: number, tick = 100) => {
  const s = run(createStation(), ...base, { type: "crew", moduleId: 3, headcount: crew });
  return { ...s, tick };
};
const states = (s: Station) => equipmentStates(s, backdropOf(s.orbit, s.tick).night);

describe("equipment as hardware (#269)", () => {
  it("every piece has a hardware look, clear of the reserved colours", () => {
    for (const id of Object.keys(EQUIPMENT_TYPES) as EquipmentTypeId[]) {
      const look = hardwareLook(id);
      for (const colour of [look.body, look.trim, ...(look.light === undefined ? [] : [look.light])]) {
        const near = reservedColours.filter((r) => colourDistance(colour, r) < LOOK_DISTANCE);
        expect(near, `${id} ${colour.toString(16)}`).toEqual([]);
      }
    }
    expect(hardwareLook("solar-panel").shape).toBe("panel");
    expect(hardwareLook("radiator").shape).toBe("fins");
    expect(hardwareLook("lab-rack").shape).toBe("rack");
  });

  it("solar panels turn to the sun through the orbit and go dark in Eclipse", () => {
    const day = states(lab(1, 100))[mountId(2, "hardpoint", 0)]!.panel!;
    const night = states(lab(1, Math.round((dayTicks({ orbit: "LEO" }) + TICKS_PER_ORBIT) / 2)))[mountId(2, "hardpoint", 0)]!.panel!;
    expect(day.lit).toBe(1);
    expect(night.lit).toBe(0);
    // Face-on, then edge-on a quarter of an orbit later.
    expect(panelState(0, 0).face).toBeCloseTo(1);
    expect(panelState(0.25, 0).face).toBeCloseTo(0.2);
    // In geostationary orbit there's no Eclipse: always lit.
    const geo = { ...lab(1, 900), orbit: "GEO" as const };
    expect(states(geo)[mountId(2, "hardpoint", 0)]!.panel!.lit).toBe(1);
  });

  it("radiators glow brighter the more heat they dump, and not at all when they don't run", () => {
    expect(radiatorGlow(1, 3, true)).toBeLessThan(radiatorGlow(2, 3, true));
    expect(radiatorGlow(5, 3, true)).toBe(1);
    expect(radiatorGlow(2, 3, false)).toBe(0);
    const quiet = lab(0);
    const busy = lab(3);
    const load = (s: Station) => heatOf(s).networks.find((n) => n.moduleIds.includes(2))!.load;
    expect(load(busy)).toBeGreaterThan(load(quiet));
    expect(states(busy)[mountId(2, "hardpoint", 3)]!.glow!).toBeGreaterThan(states(quiet)[mountId(2, "hardpoint", 3)]!.glow!);
  });

  it("lab racks blink only while they work: powered and tended; untended ones are lit steady", () => {
    const lights = (s: Station) => [0, 1, 2, 3].map((i) => states(s)[mountId(3, "slot", i)]!.light);
    // One crew member tends two racks.
    expect(lights(lab(1))).toEqual(["blinking", "blinking", "on", "on"]);
    expect(lights(lab(2))).toEqual(["blinking", "blinking", "blinking", "blinking"]);
    // No power: dark.
    const dark = { ...run(createStation(), ...base.filter((c) => !(c.type === "fit" && c.equipment === "solar-panel")), { type: "crew", moduleId: 3, headcount: 2 }), tick: 100 };
    expect(lights(dark)).toEqual(["off", "off", "off", "off"]);
    // The blink follows the clock, so it holds still when paused.
    expect([0, 1, 2, 3, 4, 5].map(blinkOn)).toEqual([true, true, true, false, false, false]);
  });
});
