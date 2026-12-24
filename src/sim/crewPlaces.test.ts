// Visitors, crew rotations and crew moves keep crew where they can be (#218).
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  campaignOf,
  createCampaign,
  failureOf,
  hatchesOf,
  type Command,
  type Station,
} from "./index";
import { finishRotations } from "./docking";

type Campaign = NonNullable<Station["campaign"]>;
const campaign = (station: Station) => station.campaign as Campaign;
const withCampaign = (station: Station, change: Partial<Campaign>): Station => ({ ...station, campaign: { ...campaign(station), ...change } });
const crewTotal = (station: Station) => station.modules.reduce((sum, m) => sum + m.crew, 0);
const escapeVehicle = (station: Station) => station.modules.find((m) => m.type === "crew-vehicle")?.id as number;

/** The starting station with its escape vehicle turned into a visitors' spacecraft with `visitors` aboard. */
function visitorsOnly(visitors: number): Station {
  const start = createCampaign(1);
  const id = escapeVehicle(start);
  return { ...start, modules: start.modules.map((m) => (m.id === id ? { ...m, crew: 0, hostFor: 99, visitors } : m)) };
}

describe("a visitors' spacecraft (#218)", () => {
  it("gives the crew no escape seats", () => {
    expect(campaignOf(visitorsOnly(1))?.seats).toBe(0);
  });

  it("is never offered to send home", () => {
    const station = withCampaign(visitorsOnly(1), { decisions: [{ id: 1, newVehicleId: 999 }] });
    expect(campaignOf(station)?.decisions[0]?.oldVehicles).toEqual([]);
  });

  it("takes no crew moved in", () => {
    const station = visitorsOnly(1);
    const from = station.modules.find((m) => m.crew > 0)?.id as number;
    const move: Command = { type: "move-crew", from, to: escapeVehicle(station) };
    expect(applyCommand(station, move).ok).toBe(false);
  });

  it("warns of water and food with only visitors aboard, as a crewed module does", () => {
    const start = visitorsOnly(2);
    const dry = withCampaign({ ...start, water: Object.fromEntries(start.modules.map((m) => [m.id, 0])) }, { cargo: { ...campaign(start).cargo, food: 0, water: 0 } });
    const warned = failureOf(dry).modules[escapeVehicle(dry)]?.warnings.map((w) => w.condition) ?? [];
    expect(warned).toEqual(expect.arrayContaining(["water", "food"]));
  });
});

describe("a crew rotation (#218)", () => {
  /** A rotation of `rotating` crew whose handover is done, with `inVehicle` crew sitting in the old escape vehicle. */
  function handedOver(rotating: number, inVehicle: number): Station {
    const start = createCampaign(1);
    const old = escapeVehicle(start);
    const from = start.modules.find((m) => m.crew > 0 && m.id !== old) as Station["modules"][number];
    const modules = start.modules.map((m) => (m.id === old ? { ...m, crew: inVehicle } : m.id === from.id ? { ...m, crew: m.crew + 4 - inVehicle } : m));
    // A newcomers' spacecraft that isn't one of the old vehicles.
    const decisions = [{ id: 1, newVehicleId: 999, rotation: { crew: rotating, handoverUntil: start.tick, leaving: old } }];
    return withCampaign({ ...start, modules }, { decisions });
  }

  it("sends home only as many as it brought, moving the rest out of the old vehicle first", () => {
    const before = handedOver(1, 3);
    const after = finishRotations(before).station;
    expect(crewTotal(after)).toBe(crewTotal(before) - 1);
  });
});

describe("moving crew (#218)", () => {
  it("is refused out of a spacecraft still docking", () => {
    const start = createCampaign(1);
    const id = escapeVehicle(start);
    const docking = { ...start, modules: start.modules.map((m) => (m.id === id ? { ...m, crew: 1, attachment: { stage: "docking" as const, until: start.tick + 100 } } : m)) };
    const to = docking.modules.find((m) => m.type === "habitat")?.id as number;
    expect(applyCommand(docking, { type: "move-crew", from: id, to })).toMatchObject({ ok: false });
  });

  it("is refused between modules on different air networks", () => {
    // On Hard an offline module cuts the air network; the far side can't be walked to.
    const start = { ...createCampaign(1), difficulty: "hard" as const };
    const habitat = start.modules.find((m) => m.type === "habitat")?.id as number;
    const lifeSupport = start.modules.find((m) => m.type === "life-support")?.id as number;
    const hub = start.modules.find((m) => m.type === "docking-hub")?.id as number;
    // The habitat sits between the hub and the life support module.
    const cut = { ...start, offline: [habitat], modules: start.modules.map((m) => (m.id === hub ? { ...m, crew: 1 } : m.id === habitat ? { ...m, crew: 0 } : m)) };
    expect(applyCommand(cut, { type: "move-crew", from: hub, to: lifeSupport })).toMatchObject({ ok: false });
  });
});

describe("closing a hatch (#218)", () => {
  const start = createCampaign(1);
  const hub = start.modules.find((m) => m.type === "docking-hub")?.id as number;
  const habitat = start.modules.find((m) => m.type === "habitat")?.id as number;
  const hatch = hatchesOf(start).find(({ connection: { a, b } }) => [a.moduleId, b.moduleId].includes(hub) && [a.moduleId, b.moduleId].includes(habitat))?.key as string;

  it("never sends crew into a burning module", () => {
    const burning: Station = { ...start, fires: [{ moduleId: hub, size: "small", since: start.tick }] };
    const result = applyCommand(burning, { type: "toggle-hatch", hatch, seal: habitat });
    if (result.ok) expect(result.station.modules.find((m) => m.id === hub)?.crew).toBe(0);
  });

  it("keeps each module's scientists among its crew", () => {
    const crewed = start.modules.find((m) => m.id === habitat)?.crew ?? 0;
    const roled = withCampaign(
      { ...start, modules: start.modules.map((m) => (m.id === habitat ? { ...m, scientists: crewed } : m)) },
      { chapter: 5, roles: { scientists: crewed, chosen: true } },
    );
    const result = applyCommand(roled, { type: "toggle-hatch", hatch, seal: habitat });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    for (const m of result.station.modules) expect(m.scientists ?? 0).toBeLessThanOrEqual(m.crew);
    expect(result.station.modules.reduce((sum, m) => sum + (m.scientists ?? 0), 0)).toBe(crewed);
  });
});
