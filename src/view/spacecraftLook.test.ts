// How spacecraft look and move (#271): a silhouette for each kind, one cell wide,
// the patch on the station's own, and the way in and off again.
import { describe, expect, it } from "vitest";
import { createCampaign, footprintOf, MODULE_TYPES, isSpacecraft, portsOf, type ModuleTypeId, type PlacedModule, type Station } from "../sim";
import { CELL, edgeFrame, MODULE_INSET } from "./geometry";
import { berthOf, departing, dockingProgress, FLIGHT, flightFade, flightOut, spacecraftKind, spacecraftLook, undocked, wayIn } from "./spacecraftLook";
import { OUTLINE } from "./spacecraftView";
import { stationDrawKey } from "./stationView";

const VEHICLE = 5;
const start = createCampaign(1);
const campaign = start.campaign!;
const change = (s: Station, m: Partial<PlacedModule>): Station => ({ ...s, modules: s.modules.map((x) => (x.id === VEHICLE ? { ...x, ...m } : x)) });
const vehicle = (s: Station) => s.modules.find((m) => m.id === VEHICLE)!;
const look = (s: Station) => spacecraftLook(s, vehicle(s))!;

describe("spacecraft looks (#271)", () => {
  it("tell each kind apart, from what it carries", () => {
    expect(spacecraftKind("crew-vehicle")).toBe("crew");
    expect(spacecraftKind("tourist-ship")).toBe("liner");
    expect(spacecraftKind("cargo-ship")).toBe("cargo");
    expect(spacecraftKind("payload")).toBe("payload");
    expect(spacecraftKind("large-payload")).toBe("large-payload");
    for (const m of start.modules) expect(spacecraftLook(start, m) !== undefined, m.type).toBe(isSpacecraft(m.type));
  });

  it("have an outline of their own each, no wider than their cell (#335)", () => {
    // How wide each is, every few px along it.
    const widths = Object.values(OUTLINE).map((sides) =>
      Array.from({ length: 30 }, (_, i) => {
        const at = i * 4.5 + 0.1;
        const j = sides.findIndex(([x], k) => k > 0 && x >= at);
        if (j < 0) return 0;
        const [[x0, y0], [x1, y1]] = [sides[j - 1]!, sides[j]!];
        return x1 === x0 ? y1 : y0 + ((y1 - y0) * (at - x0)) / (x1 - x0);
      }),
    );
    for (const w of widths) expect(Math.max(...w)).toBeLessThanOrEqual(CELL / 2 - 3);
    for (const [i, a] of widths.entries()) for (const b of widths.slice(i + 1)) expect(a.reduce((n, v, k) => n + Math.abs(v - b[k]!), 0) / a.length).toBeGreaterThan(1.5);
  });

  it("put the Mission patch on the station's own spacecraft only", () => {
    expect(look(start).patch).toEqual(start.mission);
    expect(look(change(start, { hostFor: 9 })).patch).toBeUndefined();
    expect(look(change(start, { type: "cargo-ship" })).patch).toBeUndefined();
  });

  it("lie one cell wide, straight out from their docking port, at every rotation", () => {
    for (const type of (Object.keys(MODULE_TYPES) as ModuleTypeId[]).filter(isSpacecraft)) {
      for (const rotation of [0, 90, 180, 270] as const) {
        const placement = { type, position: { x: 4, y: -3 }, rotation };
        const f = edgeFrame(portsOf(placement)[0]!);
        const b = berthOf(placement);
        expect(b.at).toEqual({ x: f.x, y: f.y });
        expect(b.out[0] + f.out[0]).toBeCloseTo(0);
        expect(b.out[1] + f.out[1]).toBeCloseTo(0);
        expect([b.width, b.height].sort((p, q) => p - q)).toEqual([CELL - MODULE_INSET * 2, footprintOf(placement).length * CELL - MODULE_INSET * 2]);
        // Its own cell is the one by the port, and the rest lie beyond it.
        const cell = { x: 4 * CELL + MODULE_INSET, y: -3 * CELL + MODULE_INSET };
        expect(b.left).toBeLessThanOrEqual(cell.x);
        expect(b.top).toBeLessThanOrEqual(cell.y);
        expect(b.left + b.width).toBeGreaterThanOrEqual(cell.x + CELL - MODULE_INSET * 2);
        expect(b.top + b.height).toBeGreaterThanOrEqual(cell.y + CELL - MODULE_INSET * 2);
      }
    }
  });

  it("are leaving once unloaded, or once chosen to take the old crew home", () => {
    expect(look(start).leaving).toBe(false);
    const delivery = { moduleId: VEHICLE, cargo: { food: 0, water: 0, equipment: {} } };
    const unloading = { ...start, campaign: { ...campaign, deliveries: [delivery] } };
    const unloaded = { ...start, campaign: { ...campaign, deliveries: [{ ...delivery, leavesAt: 60 }] } };
    const rotation = { crew: 2, handoverUntil: 300, leaving: VEHICLE };
    expect(look(unloading).leaving).toBe(false);
    expect(look(unloaded).leaving).toBe(true);
    expect(look({ ...start, campaign: { ...campaign, decisions: [{ id: 1, newVehicleId: 9, rotation }] } }).leaving).toBe(true);
  });
});

describe("flying in and off (#271)", () => {
  it("come in from far off, always nearer, slowing to a stop at the port", () => {
    expect(flightOut(0)).toBe(FLIGHT);
    expect(flightOut(1)).toBe(0);
    const steps = Array.from({ length: 20 }, (_, i) => flightOut(i / 20) - flightOut((i + 1) / 20));
    steps.forEach((step, i) => {
      expect(step).toBeGreaterThan(0);
      if (i > 0) expect(step).toBeLessThan(steps[i - 1]!);
    });
    expect(flightFade(0)).toBe(0);
    expect(flightFade(0.5)).toBe(1);
  });

  it("follow the docking, between ticks too", () => {
    expect(dockingProgress({ until: 400 }, 300, 100)).toBe(0);
    expect(dockingProgress({ until: 400 }, 300, 250)).toBe(0.5);
    expect(dockingProgress({ until: 400 }, 300, 250.5)).toBeGreaterThan(0.5);
    expect(dockingProgress({ until: 400 }, 300, 500)).toBe(1);
  });

  it("bring a module in from the side it doesn't join by", () => {
    expect(wayIn("west")).toEqual([1, 0]);
    expect(wayIn("south")).toEqual([0, -1]);
  });

  it("go off from the port and out of sight, or fade where they stand when motion is reduced", () => {
    expect(departing(0, false)).toEqual({ out: 0, alpha: 1 });
    expect(departing(0.5, false).out).toBeGreaterThan(0);
    expect(departing(1, false)).toEqual({ out: FLIGHT, alpha: 0 });
    expect(departing(0.5, true)).toEqual({ out: 0, alpha: 0.5 });
  });

  it("only what was docked and has gone flies off: not one undone while docking, nor in the sandbox or another game", () => {
    const gone = { ...start, tick: start.tick + 1, modules: start.modules.filter((m) => m.id !== VEHICLE) };
    expect(undocked(start, gone).map((m) => m.id)).toEqual([VEHICLE]);
    expect(undocked(start, start)).toEqual([]);
    expect(undocked(change(start, { attachment: { stage: "docking", until: 99 } }), gone)).toEqual([]);
    expect(undocked({ ...start, campaign: null }, { ...gone, campaign: null })).toEqual([]);
    expect(undocked({ ...start, tick: 500 }, gone)).toEqual([]);
    const noHabitat = { ...gone, modules: start.modules.filter((m) => m.type !== "habitat") };
    expect(undocked(start, noHabitat)).toEqual([]);
  });
});

describe("the station's drawing (#271)", () => {
  const key = (s: Station) => stationDrawKey(s, { look: "illustrated" });
  it("is drawn again when the patch changes or a ship is about to leave, and never for the schematic", () => {
    const renamed = { ...start, mission: { ...start.mission, shape: start.mission.shape === "round" ? ("shield" as const) : ("round" as const) } };
    const leaving = { ...start, campaign: { ...campaign, deliveries: [{ moduleId: VEHICLE, cargo: { food: 0, water: 0, equipment: {} }, leavesAt: 60 }] } };
    for (const s of [renamed, leaving]) {
      expect(key(s)).not.toBe(key(start));
      expect(stationDrawKey(s)).toBe(stationDrawKey(start));
    }
  });
});
