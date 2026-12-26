// What a module's details say first (#372), worked out without a browser.
import { describe, expect, it } from "vitest";
import { createCampaign, mountKey, type Station } from "../sim";
import { connectionsFigure, crewFigure, equipmentFigure, moduleProblems, moduleState, powerFigure, shedOrder } from "./moduleDetails";

const station = createCampaign(1);
const of = (type: string, s: Station = station) => s.modules.find((m) => m.type === type)!;
const lifeSupport = of("life-support");
const habitat = of("habitat");
const spares = (kg: number): Station => ({ ...station, campaign: { ...station.campaign!, cargo: { ...station.campaign!.cargo, spares: kg, extinguishers: 1 } } });
const titles = (s: Station, m = lifeSupport) => moduleProblems(s, m).map((p) => p.title);

describe("a module's state and problems", () => {
  it("says it's working, with nothing wrong", () => {
    expect(moduleState(station, lifeSupport)).toEqual({ text: "Working", tone: "" });
    expect(moduleProblems(station, lifeSupport)).toEqual([]);
  });

  it("puts a fire first, with what it takes and the button that fights it", () => {
    const burning: Station = { ...spares(0), fires: [{ moduleId: lifeSupport.id, size: "small", since: 0, fuel: 1 } as unknown as Station["fires"][number]] };
    const [fire] = moduleProblems(burning, lifeSupport);
    expect(fire).toMatchObject({ mark: "fire", tone: "bad", action: { label: "Fight fire", command: { type: "queue-fight-fire", moduleId: lifeSupport.id } } });
    expect(fire?.text).toBe("A small fire is burning here: it will grow. Fighting it takes 1 extinguisher (1 in the hold).");
  });

  it("offers a refit for a burnt out module, and doesn't say offline twice", () => {
    const burnt: Station = { ...spares(50), burntOut: [lifeSupport.id], offline: [lifeSupport.id] };
    expect(moduleState(burnt, of("life-support", burnt))).toEqual({ text: "Burnt out", tone: "bad" });
    expect(titles(burnt)[0]).toBe("Burnt out");
    expect(titles(burnt)).not.toContain("Offline");
    expect(moduleProblems(burnt, lifeSupport)[0]?.action?.label).toBe("Refit");
  });

  it("offers a search anywhere while a leak is hidden, and a patch where it was found", () => {
    const leak = { moduleId: lifeSupport.id, size: "small" as const, found: false } as Station["leaks"][number];
    const hidden = { ...spares(0), leaks: [leak] };
    expect(moduleProblems(hidden, habitat).map((p) => p.action?.label)).toEqual(["Find leak"]);
    const found = { ...hidden, leaks: [{ ...leak, found: true }] };
    expect(moduleProblems(found, lifeSupport).map((p) => p.action?.label)).toEqual(["Patch"]);
    expect(moduleProblems(found, habitat)).toEqual([]);
  });

  it("says what holds an offline module, and gives each reading in trouble its fix", () => {
    const hot: Station = { ...station, offline: [lifeSupport.id], temperature: { ...station.temperature, [lifeSupport.id]: 35 } };
    expect(moduleState(hot, lifeSupport)).toEqual({ text: "Offline", tone: "bad" });
    expect(titles(hot)).toEqual(["Offline", "Hot: 35.0 °C"]);
    for (const p of moduleProblems(hot, lifeSupport)) expect(p.text, p.title).toMatch(/^[A-Z].*\.$/);
  });
});

describe("the figure each folded group shows", () => {
  it("counts what's fitted, until something is damaged or due for service", () => {
    expect(equipmentFigure(station, lifeSupport).figure).toMatch(/^\d of \d fitted$/);
    const key = mountKey(lifeSupport.id, { kind: "slot", index: 0 });
    const old: Station = { ...station, campaign: { ...station.campaign!, chapter: 4, failures: {} as never }, wear: { [key]: 0.8 } };
    expect(equipmentFigure(old, lifeSupport)).toEqual({ figure: "1 due for service", tone: "warn" });
    expect(equipmentFigure({ ...old, damaged: [key] }, lifeSupport)).toEqual({ figure: "1 damaged", tone: "bad" });
  });

  it("gives crew and air, power and heat, and connections their main figure", () => {
    expect(crewFigure(station, habitat)?.figure).toMatch(/^2 of \d · good air$/);
    expect(crewFigure(station, of("truss"))).toBeNull();
    expect(powerFigure(station, habitat)?.figure).toMatch(/^\d\.\d kW · \d+\.\d °C$/);
    expect(connectionsFigure(station, habitat).figure).toMatch(/^\d( of \d full)?$/);
    const stale: Station = { ...station, air: { ...station.air, [habitat.id]: { ...station.air[habitat.id]!, co2: 5 } } };
    expect(crewFigure(stale, habitat)?.tone).toBe("bad");
  });

  it("says when equipment is shed in words", () => {
    expect(shedOrder(1)).toBe("When power runs short it's last to be shed. On batteries it runs until they're empty.");
    expect(shedOrder(3)).toBe("When power runs short it's second to be shed. On batteries it runs down to 30% charge.");
    expect(shedOrder(4)).toBe("When power runs short it's first to be shed. On batteries it runs down to 50% charge.");
  });
});
