// Crew as figures in the Illustrated look (#270): one each, standing in their
// module, at the part while they work a job, outside on a spacewalk, and a
// number when a module is too full.
import { describe, expect, it } from "vitest";
import { applyCommand, createCampaign, createStation, crewMembers, facingCell, hardpointsOf, isSpacecraft, MODULE_TYPES, type Command, type EquipmentTypeId, type ModuleTypeId, type PlacedModule, type Station } from "../sim";
import { bodyOf, bodyWide, crewPlaces, crewScene, DRIFT, driftAt, keptClear, LOOKS, personLook, type CrewFigure } from "./crewLook";
import { bounds, CELL, hullInset, MODULE_INSET, WALL, type Point, type Rect } from "./geometry";
import { rackCentre } from "./interior";
import { colourDistance, hardware, LOOK_DISTANCE, palette, reservedColours } from "./palette";
import { stationDrawKey } from "./stationView";

const run = (station: Station, ...commands: Command[]): Station =>
  commands.reduce((s, c) => {
    const r = applyCommand(s, c);
    if (!r.ok) throw new Error(`${r.reason}: ${r.message}`);
    return r.station;
  }, station);
const campaign = (s: Station) => s.campaign as NonNullable<Station["campaign"]>;
const stocked = (equipment: Partial<Record<EquipmentTypeId, number>>, start = createCampaign(1)): Station => ({
  ...start,
  campaign: { ...campaign(start), cargo: { ...campaign(start).cargo, equipment } },
});
const change = (s: Station, id: number, m: Partial<PlacedModule>): Station => ({ ...s, modules: s.modules.map((x) => (x.id === id ? { ...x, ...m } : x)) });
const byModule = (figures: CrewFigure[]) => {
  const n: Record<number, number> = {};
  for (const f of figures) n[f.moduleId] = (n[f.moduleId] ?? 0) + 1;
  return n;
};
const module = (s: Station, id: number) => s.modules.find((m) => m.id === id)!;

// The starting campaign: docking hub 1 (the airlock), truss 2, habitat 3 with both crew, life support 4, escape vehicle 5.
const HABITAT = 3;

describe("crew figures (#270)", () => {
  it("draw one for each crew record, inside the module they're in", () => {
    const s = createCampaign(1);
    const { figures, crowded } = crewScene(s);
    expect(crowded).toEqual([]);
    const records: Record<number, number> = {};
    for (const p of crewMembers(s)) records[p.moduleId] = (records[p.moduleId] ?? 0) + 1;
    expect(figures.length).toBeGreaterThan(0);
    expect(byModule(figures)).toEqual(records);
    for (const f of figures) {
      const { left, top, width, height } = bounds(module(s, f.moduleId));
      expect(f.x).toBeGreaterThan(left);
      expect(f.x).toBeLessThan(left + width);
      expect(f.y).toBeGreaterThan(top);
      expect(f.y).toBeLessThan(top + height);
      expect(f).toMatchObject({ wears: "general", outside: false });
    }
  });

  it("stand still as time passes, and show in the sandbox, which keeps no records", () => {
    const s = createCampaign(1);
    expect(crewScene({ ...s, tick: s.tick + 1 })).toEqual(crewScene(s));
    const sandbox = createStation();
    expect(crewScene(change(sandbox, 1, { crew: 2 })).figures).toHaveLength(2);
  });

  it("float at the rack they're fitting, heads to it", () => {
    const s = run(stocked({ "data-storage": 1 }), { type: "queue-install", moduleId: HABITAT, mount: { kind: "slot", index: 2 }, equipment: "data-storage" });
    const { figures } = crewScene(s);
    expect(figures).toHaveLength(crewMembers(s).length);
    const working = figures.filter((f) => f.jobId !== undefined);
    expect(working).toHaveLength(1);
    const rack = rackCentre(module(s, HABITAT), 2);
    expect(working[0]!.moduleId).toBe(HABITAT);
    expect(Math.hypot(working[0]!.x - rack.x, working[0]!.y - rack.y)).toBeLessThan(CELL * 0.75);
    // Heads towards the rack.
    expect(Math.cos(working[0]!.heading - Math.atan2(rack.y - working[0]!.y, rack.x - working[0]!.x))).toBeGreaterThan(0.5);
  });

  it("go to the job's module when it isn't the one they live in", () => {
    const s = run(createCampaign(1), { type: "queue-removal", moduleId: 1, mount: { kind: "slot", index: 0 } });
    const before = byModule(crewScene(createCampaign(1)).figures);
    const after = byModule(crewScene(s).figures);
    expect(after[1]).toBe((before[1] ?? 0) + 1);
    expect(after[HABITAT]).toBe(before[HABITAT]! - 1);
  });

  it("go outside in a pair along the hull on a spacewalk", () => {
    const s = run(stocked({ antenna: 1 }), { type: "queue-install", moduleId: HABITAT, mount: { kind: "hardpoint", index: 0 }, equipment: "antenna" });
    const outside = crewScene(s).figures.filter((f) => f.outside);
    expect(outside).toHaveLength(2);
    const cell = facingCell(hardpointsOf(s, module(s, HABITAT))[0]!);
    // In the cell the hardpoint faces, or just at the hull beside it.
    for (const f of outside) {
      expect(Math.abs(f.x - (cell.x + 0.5) * CELL)).toBeLessThan(CELL * 0.6);
      expect(Math.abs(f.y - (cell.y + 0.5) * CELL)).toBeLessThan(CELL * 0.6);
    }
    expect(crewScene(s).figures).toHaveLength(crewMembers(s).length);
  });

  it("wear their role's patch, and engineers take the jobs first, as the queue does", () => {
    const start = createCampaign(1);
    const roled: Station = { ...change(start, HABITAT, { crew: 2, scientists: 1 }), campaign: { ...campaign(start), roles: { scientists: 1, chosen: true } } };
    const wears = crewScene(roled).figures.filter((f) => f.moduleId === HABITAT).map((f) => f.wears);
    expect(wears.sort()).toEqual(["engineer", "scientist"]);
    const s = run(stocked({ "data-storage": 1 }, roled), { type: "queue-install", moduleId: HABITAT, mount: { kind: "slot", index: 2 }, equipment: "data-storage" });
    expect(crewScene(s).figures.find((f) => f.jobId !== undefined)?.wears).toBe("engineer");
  });

  it("show visitors in civilian clothes", () => {
    const s = change(createCampaign(1), HABITAT, { crew: 0, visitors: 3 });
    expect(crewScene(s).figures.filter((f) => f.moduleId === HABITAT).map((f) => f.wears)).toEqual(["civilian", "civilian", "civilian"]);
  });

  it("are a number in a spacecraft, a closed hull (#271), crew and visitors alike", () => {
    const start = createCampaign(1);
    const id = start.modules.find((m) => m.type === "crew-vehicle")!.id;
    const s = change(start, id, { crew: 1, visitors: 3 });
    expect(crewScene(s).figures.filter((f) => f.moduleId === id)).toEqual([]);
    expect(crewScene(s).crowded).toEqual([{ moduleId: id, people: 4 }]);
    expect(crewScene(start).crowded).toEqual([]);
  });

  it("stand at a cargo ship's hatch while they unload it (#271), facing in, and aren't counted aboard", () => {
    for (const rotation of [0, 180] as const) {
      const start = createCampaign(1);
      const id = 5;
      const position = rotation === 0 ? { x: -1, y: 0 } : { x: 1, y: 0 };
      const c = campaign(start);
      const s: Station = {
        ...change(start, id, { type: "cargo-ship", rotation, position }),
        campaign: { ...c, jobs: [{ id: 1, kind: "unload", moduleId: id, duration: 60, progress: 0 }] as unknown as typeof c.jobs, deliveries: [{ moduleId: id, cargo: { food: 0, water: 0, equipment: { battery: 1 } } }] },
      };
      const scene = crewScene(s);
      const working = scene.figures.filter((f) => f.jobId !== undefined);
      expect(working).toHaveLength(1);
      // Where the ship meets the hub, at the cells' edge.
      expect(working[0]).toMatchObject({ moduleId: id, outside: false, x: rotation === 0 ? 0 : CELL, y: CELL / 2 });
      expect(Math.cos(working[0]!.heading)).toBeCloseTo(rotation === 0 ? -1 : 1);
      expect(scene.crowded).toEqual([]);
    }
  });

  it("draw nothing of the station again when crew move or a job starts (#384), but the number in a module too full", () => {
    const s = stocked({ "data-storage": 1 });
    const look = { look: "illustrated" as const };
    const key = (x: Station) => stationDrawKey(x, look);
    const working = run(s, { type: "queue-install", moduleId: HABITAT, mount: { kind: "slot", index: 2 }, equipment: "data-storage" });
    const moved = run(s, { type: "move-crew", from: HABITAT, to: 1 });
    expect(key({ ...s, tick: s.tick + 1 })).toBe(key(s));
    expect(key(working)).toBe(key(s));
    expect(key(moved)).toBe(key(s));
    const full = change(s, 1, { crew: 40 });
    expect(key(full)).not.toBe(key(s));
    expect(stationDrawKey(full)).toBe(stationDrawKey(s));
  });

  /** Whether a body, drifting as far as it may, is clear of a rectangle. */
  const clearOf = (f: Parameters<typeof bodyOf>[0], r: Rect): boolean => bodyOf(f).every((p: Point) => Math.hypot(Math.max(r.x - p.x, 0, p.x - r.x - r.w), Math.max(r.y - p.y, 0, p.y - r.y - r.h)) >= bodyWide(f.size) - 1e-6);

  it("show those who fit, and a number for everyone, when a module is too full (#336)", () => {
    const start = createCampaign(1);
    const spots = crewPlaces(module(start, 1), Array.from({ length: 40 }, () => ({}))).length;
    expect(spots).toBeGreaterThanOrEqual(2);
    const few = crewScene(change(start, 1, { crew: 2 }));
    expect(few.crowded).toEqual([]);
    expect(byModule(few.figures)[1]).toBe(2);
    const over = crewScene(change(start, 1, { crew: spots + 1 }));
    expect(over.crowded).toEqual([{ moduleId: 1, people: spots + 1 }]);
    expect(byModule(over.figures)[1]).toBe(spots);
  });

  it("fit in every module up to the crew it's made for, whichever way it's turned: over no slot, fitting, badge or wall, nor each other, however they drift (#336, #337)", () => {
    for (const type of (Object.keys(MODULE_TYPES) as ModuleTypeId[]).filter((t) => !isSpacecraft(t))) {
      for (const rotation of [0, 90, 180, 270] as const) {
        const m = { ...createStation().modules[0]!, type, rotation, position: { x: 3, y: -2 }, slots: Array.from({ length: MODULE_TYPES[type].slots }, () => null) };
        const places = crewPlaces(m, Array.from({ length: MODULE_TYPES[type].maxCrew }, () => ({})));
        expect(places.length, `${type} at ${rotation}`).toBe(MODULE_TYPES[type].maxCrew);
        const b = bounds(m);
        const wall = WALL + hullInset(type) - MODULE_INSET;
        // In the ring they rest in their beds, so only the rest is kept clear.
        const clear = type === "centrifuge-ring" ? keptClear(m).slice(-1) : keptClear(m);
        for (const place of places) {
          for (const clock of [0, 13, 40, 77]) {
            const by = driftAt(place, clock, false);
            const now = { ...place, x: place.x + by.x, y: place.y + by.y, heading: place.heading + by.turn };
            for (const r of clear) expect(clearOf(now, r), `${type} at ${rotation}`).toBe(true);
            for (const p of bodyOf(now)) {
              const r = bodyWide(now.size) - 1e-6;
              expect(p.x - r >= b.left + wall && p.x + r <= b.left + b.width - wall && p.y - r >= b.top + wall && p.y + r <= b.top + b.height - wall, `${type} at ${rotation}`).toBe(true);
            }
          }
          for (const other of places) if (other !== place) for (const p of bodyOf(place)) for (const q of bodyOf(other)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThanOrEqual(bodyWide(place.size) + bodyWide(other.size) + place.drift + other.drift - 1e-6);
        }
      }
    }
  });

  it("drift slightly, in real time, and hold still when paused or motion is reduced (#337)", () => {
    const f = { x: 10, y: 20, drift: DRIFT };
    const far = Array.from({ length: 400 }, (_, clock) => driftAt(f, clock, false));
    expect(Math.max(...far.map((d) => Math.hypot(d.x, d.y)))).toBeLessThanOrEqual(DRIFT);
    expect(Math.max(...far.map((d) => Math.abs(d.x)))).toBeGreaterThan(0.3);
    // The clock stops while paused.
    expect(driftAt(f, 50, false)).toEqual(driftAt(f, 50, false));
    expect(driftAt(f, 50, true)).toEqual({ x: 0, y: 0, turn: 0 });
  });

  it("keep their own look for as long as they're aboard, from the campaign's seed and their record (#336)", () => {
    const s = createCampaign(7);
    const looks = (x: Station) => crewScene(x).figures.map((f) => JSON.stringify(f.look)).sort();
    const expected = crewMembers(s).map((p) => JSON.stringify(personLook(7, p.id))).sort();
    expect(looks(s)).toEqual(expected);
    // Wherever they go, whatever the time, and after a save.
    const before = JSON.stringify(s);
    expect(looks(run(s, { type: "move-crew", from: HABITAT, to: 1 }))).toEqual(expected);
    expect(looks(JSON.parse(before) as Station)).toEqual(expected);
    expect(JSON.stringify(s)).toBe(before);
    // People differ, and so do campaigns.
    expect(new Set(Array.from({ length: 60 }, (_, id) => JSON.stringify(personLook(7, id)))).size).toBeGreaterThan(30);
    expect(personLook(7, 1)).not.toEqual(personLook(8, 1));
    for (let id = 0; id < 60; id++) {
      const p = personLook(7, id);
      expect(p.skin < LOOKS.skin && p.hair < LOOKS.hair && p.style < LOOKS.style && p.pose < LOOKS.pose).toBe(true);
    }
    // The sandbox keeps no records: a look comes from the module and the place in it.
    const sandbox = change(createStation(), 1, { crew: 2 });
    expect(crewScene(sandbox).figures.map((f) => f.look)).toEqual([personLook(1, 0), personLook(1, 1)]);
  });

  it("wear colours clear of the reserved ones, and told apart from each other", () => {
    const patches = [hardware.patchGeneral, hardware.patchScientist, hardware.patchEngineer];
    const clothes = [hardware.crewClothes, hardware.civilian, hardware.spacesuit];
    for (const c of [...patches, ...clothes]) expect(reservedColours.filter((r) => colourDistance(c, r) < LOOK_DISTANCE), c.toString(16)).toEqual([]);
    for (const set of [patches, clothes]) for (const [i, a] of set.entries()) for (const b of set.slice(i + 1)) expect(colourDistance(a, b)).toBeGreaterThan(LOOK_DISTANCE);
    const floors = Object.entries(hardware).flatMap(([name, c]) => (/^room(?!Light)/.test(name) ? [c as number] : []));
    expect(floors.length).toBeGreaterThan(5);
    // They stand out on every room's floor, the plain Corridor's included (#336).
    for (const c of clothes) for (const floor of floors) expect(colourDistance(c, floor), `${c.toString(16)} on ${floor.toString(16)}`).toBeGreaterThan(40);
    expect([hardware.skins.length, hardware.hairs.length]).toEqual([LOOKS.skin, LOOKS.hair]);
    // Red stripes are nowhere near the warning red (#337).
    expect(colourDistance(hardware.suitStripe, palette.danger)).toBeGreaterThan(LOOK_DISTANCE);
    // Each patch shows on the clothes it's sewn to.
    for (const p of patches) expect(colourDistance(p, hardware.crewClothes)).toBeGreaterThan(LOOK_DISTANCE);
  });
});
