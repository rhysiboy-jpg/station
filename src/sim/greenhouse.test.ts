// The Greenhouse (#237, rule R20): its grow lights grow a crop that puts food
// in the hold every orbit once grown, and dies after an orbit without power or water.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  createCampaign,
  cropReading,
  EQUIPMENT_TYPES,
  GREENHOUSE,
  loadStation,
  mountKey,
  startWear,
  saveStation,
  TICKS_PER_ORBIT,
  type Station,
} from "./index";
import { batteryKey } from "./power";
import { newModule } from "./station";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const ORBIT = TICKS_PER_ORBIT;
const FOOD = EQUIPMENT_TYPES["grow-lights"].foodPerOrbit;

/**
 * Chapter 6, with a Greenhouse joined below the life support module, and power and cooling for it: a third
 * solar panel on the truss, batteries in the habitat for the eclipse, and a second radiator on the life support module.
 */
function withGreenhouse(): { station: Station; id: number } {
  const s = createCampaign(1);
  const id = s.nextModuleId;
  const greenhouse = newModule(id, { type: "greenhouse", position: { x: 0, y: 6 }, rotation: 0 });
  const modules = s.modules.map((m) =>
    m.type === "truss" ? { ...m, hardpoints: m.hardpoints.map((e) => e ?? ("solar-panel" as const)) } : m.type === "habitat"
        ? { ...m, slots: m.slots.map(() => "battery" as const) }
        : m.type === "life-support"
          ? { ...m, hardpoints: m.hardpoints.map((e) => e ?? ("radiator" as const)) }
          : m,
  );
  // The batteries start full.
  const batteries = Object.fromEntries(modules.flatMap((m) => m.slots.flatMap((e, i) => (e === "battery" ? [[batteryKey(m.id, i), EQUIPMENT_TYPES.battery.storage]] : []))));
  return { id, station: { ...s, batteries, nextModuleId: id + 1, modules: [...modules, greenhouse], campaign: { ...campaign(s), chapter: 6 } } };
}

describe("the Greenhouse (#237)", () => {
  it("comes with its grow lights fitted, and they can't be taken out", () => {
    const { station, id } = withGreenhouse();
    expect(station.modules.find((m) => m.id === id)?.slots).toEqual(["grow-lights"]);
    expect(applyCommand(station, { type: "queue-removal", moduleId: id, mount: { kind: "slot", index: 0 } })).toMatchObject({ ok: false, reason: "built-in" });
  });

  it("grows its first crop in 4 orbits, then puts food in the hold every orbit", () => {
    const { station, id } = withGreenhouse();
    const before = advance(station, GREENHOUSE.firstCropOrbits * ORBIT - 1);
    expect(campaign(before).harvests).toBeUndefined();
    expect(cropReading(before, id)).toMatchObject({ state: "growing" });
    const first = advance(before, 1);
    expect(campaign(first).harvests).toBe(1);
    expect(campaign(first).news.some((n) => n.text.startsWith("First harvest"))).toBe(true);
    const food = campaign(first).cargo.food;
    const next = advance(first, ORBIT);
    expect(campaign(next).harvests).toBe(2);
    expect(cropReading(next, id)).toMatchObject({ state: "harvesting", foodPerOrbit: FOOD });
    // The crew ate an orbit's food meanwhile.
    expect(campaign(next).cargo.food).toBeGreaterThan(food - 0.5);
  });

  it("meets chapter 6's first milestone with the first harvest", () => {
    const { station } = withGreenhouse();
    expect(campaign(advance(station, GREENHOUSE.firstCropOrbits * ORBIT)).milestonesMet).toContain(0);
  });

  it("loses its crop after a full orbit without power, with news, and starts again", () => {
    const { station, id } = withGreenhouse();
    const growing = advance(station, 2 * ORBIT);
    // Every light on the station goes out: no solar panels, no batteries.
    const dark: Station = { ...growing, batteries: {}, modules: growing.modules.map((m) => ({ ...m, hardpoints: m.hardpoints.map((e) => (e === "solar-panel" ? null : e)), slots: m.slots.map((e) => (e === "battery" ? null : e)) })) };
    const almost = advance(dark, ORBIT - 1);
    expect(cropReading(almost, id)).toMatchObject({ state: "stopped" });
    expect(cropReading(almost, id)?.orbitsToDie).toBeGreaterThan(0);
    const died = advance(almost, 1);
    expect(campaign(died).crops?.[id]).toEqual({ grown: 0, dry: 0 });
    expect(campaign(died).news.at(-1)?.text).toMatch(/crop died/);
    // It doesn't die again while there's nothing to lose.
    expect(campaign(advance(died, ORBIT)).news.filter((n) => /crop died/.test(n.text))).toHaveLength(1);
  });

  it("doesn't grow until it's hooked up, and says why", () => {
    const { station, id } = withGreenhouse();
    const docking: Station = { ...station, modules: station.modules.map((m) => (m.id === id ? { ...m, attachment: { stage: "hook-up" } } : m)) } as Station;
    expect(cropReading(docking, id)).toMatchObject({ state: "stopped", why: "it isn't hooked up yet" });
  });

  it("is nothing to the inspector but a Greenhouse", () => {
    const { station } = withGreenhouse();
    expect(cropReading(station, 1)).toBeUndefined();
  });

  it("keeps its crop and harvests in saves", () => {
    const { station, id } = withGreenhouse();
    const s = advance(station, GREENHOUSE.firstCropOrbits * ORBIT + 10);
    const back = loadStation(saveStation(s));
    if (!back.ok) throw new Error(back.message);
    expect(campaign(back.station).crops?.[id]).toEqual(campaign(s).crops?.[id]);
    expect(campaign(back.station).harvests).toBe(1);
  });

  it("has grow lights that wear like any other equipment", () => {
    const { station, id } = withGreenhouse();
    const worn = advance(startWear(station), ORBIT);
    expect(worn.wear[mountKey(id, { kind: "slot", index: 0 })] ?? 0).toBeGreaterThan(0);
  });
});
