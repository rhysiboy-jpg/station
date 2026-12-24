// Ship sizes and docking approaches (#298): each spacecraft covers its cells, and every docking port keeps a clear
// way in, both ways round. The starting station's hub is at the origin, its free docking port facing east and the
// escape vehicle at its west one.
import { describe, expect, it } from "vitest";
import {
  APPROACH_CELLS,
  applyCommand,
  approachPreview,
  checkPlacement,
  createCampaign,
  DOCKING_TICKS,
  advance,
  dockingSpots,
  footprintOf,
  freeDockingPorts,
  hardpointsOf,
  isSpacecraft,
  loadStation,
  MODULE_TYPES,
  portsOf,
  saveStation,
  type CommandResult,
  type ModuleTypeId,
  type Placement,
  type Station,
} from "./index";
import { approachCells, dockingPortsOf, approachOf } from "./approach";
import { facesOf } from "./attitude";
import { fitEquipment } from "./equipment";
import { facingCell, hardpointPositionsOf } from "./geometry";
import { newModule } from "./station";

const types = Object.keys(MODULE_TYPES) as ModuleTypeId[];
const ROTATIONS = [0, 90, 180, 270] as const;
const keys = (cells: { x: number; y: number }[]) => cells.map((c) => `${c.x},${c.y}`);
const ok = (r: CommandResult): Station => {
  if (!r.ok) throw new Error(`expected ok, got ${r.reason}: ${r.message}`);
  return r.station;
};
const campaign = (s: Station) => s.campaign as NonNullable<Station["campaign"]>;
const start = createCampaign(1);
/** The station with more modules set down on it, wherever they are. */
const having = (s: Station, ...parts: Placement[]): Station =>
  parts.reduce((t, p) => ({ ...t, modules: [...t.modules, newModule(t.nextModuleId, p)], nextModuleId: t.nextModuleId + 1 }), s);
const waiting = (s: Station, module: ModuleTypeId): Station => ({ ...s, campaign: { ...campaign(s), arrivals: [{ id: 1, module }], nextArrivalId: 2 } });
const dock = (s: Station, module: ModuleTypeId): Station => {
  const w = waiting(s, module);
  const spot = dockingSpots(w, 1)[0];
  if (!spot) throw new Error("no free docking port");
  return ok(applyCommand(w, { type: "dock", arrivalId: 1, position: spot.position, rotation: spot.rotation }));
};
const refusal = (s: Station, p: Placement) => {
  const r = checkPlacement(s, p);
  return r.ok ? { reason: "ok", message: "" } : r;
};
/** A corridor hanging down across row 0 at this column, a hardpoint each side there, from a node put there to join it to. */
const across = (x: number) => ({ node: { type: "core-node", position: { x, y: -2 }, rotation: 0 } as Placement, corridor: { type: "corridor", position: { x, y: -1 }, rotation: 0 } as Placement });
/** A docking node beside a node put there: its docking ports face east and west along row 20. */
const far = { type: "core-node", position: { x: 20, y: 19 }, rotation: 0 } as Placement;
const dockingNode = { type: "docking-node", position: { x: 20, y: 20 }, rotation: 0 } as Placement;

describe("a spacecraft's size (#298)", () => {
  it("is 2 cells, and 3 for the tourists' ship, one cell wide and straight out from its docking port at every rotation", () => {
    for (const type of types.filter(isSpacecraft)) {
      for (const rotation of ROTATIONS) {
        const p: Placement = { type, position: { x: 4, y: -3 }, rotation };
        const cells = footprintOf(p);
        expect(cells).toHaveLength(type === "tourist-ship" ? 3 : 2);
        expect(cells[0]).toEqual(p.position);
        // The port it comes to, on the far side of its own: its cells are the start of that port's approach.
        const own = portsOf(p)[0]!;
        const host = { ...facingCell(own), side: ({ north: "south", south: "north", east: "west", west: "east" } as const)[own.side] };
        expect(cells, `${type} at ${rotation}`).toEqual(approachOf(host).slice(0, cells.length));
      }
    }
  });

  it("covers its cells while it's docking and once docked", () => {
    const docking = dock(start, "cargo-ship");
    const ship = (s: Station) => footprintOf(s.modules.find((m) => m.type === "cargo-ship")!);
    expect(keys(ship(docking))).toEqual(["1,0", "2,0"]);
    expect(keys(ship(advance(docking, DOCKING_TICKS)))).toEqual(["1,0", "2,0"]);
  });
});

describe("an escape vehicle's length (#298)", () => {
  it("is no cover from debris: only its cell at the port shelters what's behind it", () => {
    // The free port's spacecraft reaches from (1,0) to (2,0); a node well below each cell faces up at it.
    const s = having(start, { type: "crew-vehicle", position: { x: 1, y: 0 }, rotation: 180 }, { type: "core-node", position: { x: 1, y: 30 }, rotation: 0 }, { type: "core-node", position: { x: 2, y: 30 }, rotation: 0 });
    const without = { ...s, modules: s.modules.filter((m) => m.position.y === 30 || (m.type === "crew-vehicle" && m.position.x === 1)) };
    const open = without.modules.filter((m) => m.type === "core-node").map((m) => facesOf(without, "north").find((f) => f.moduleId === m.id && f.side === "north")?.open);
    expect(open).toEqual([false, true]);
  });
});

describe("a docking port's approach (#298)", () => {
  it("is as long as the longest spacecraft, at every docking port, whatever is docked there", () => {
    expect(APPROACH_CELLS).toBe(3);
    const cells = ["1,0", "2,0", "3,0", "-1,0", "-2,0", "-3,0"].sort();
    expect([...approachCells(start.modules).keys()].sort()).toEqual(cells);
    expect([...approachCells(dock(start, "cargo-ship").modules).keys()].sort()).toEqual(cells);
  });

  it("never runs over its own module, its hardpoints' cells or its other ports' approaches", () => {
    for (const type of types) {
      const p: Placement = { type, position: { x: 0, y: 0 }, rotation: 0 };
      const own = new Set(keys([...footprintOf(p), ...hardpointPositionsOf(p).map(facingCell)]));
      const cells = dockingPortsOf(p).flatMap((port) => keys(approachOf(port)));
      expect(new Set(cells).size, type).toBe(cells.length);
      expect(cells.filter((c) => own.has(c)), type).toEqual([]);
    }
  });

  it("takes no module, free or with a ship docked, and says whose it is", () => {
    for (const x of [1, 2, 3]) {
      // Ending on row 0: the habitat is below it.
      const node: Placement = { ...across(x).node, position: { x, y: -3 } };
      const corridor: Placement = { ...across(x).corridor, position: { x, y: -2 } };
      const r = refusal(having(start, node), corridor);
      expect(r.reason, `column ${x}`).toBe("blocks-docking-port");
      expect(r.message).toMatch(/approach to the docking hub's east docking port/);
      expect(refusal(having(dock(start, "cargo-ship"), node), corridor).reason, `column ${x}, ship docked`).toBe(x === 3 ? "blocks-docking-port" : "overlaps");
    }
    const { node, corridor } = across(4);
    expect(refusal(having(start, node), corridor).reason).toBe("ok");
  });

  it("takes no external equipment, fitted or queued, free or with a ship docked", () => {
    for (const s of [start, dock(start, "cargo-ship")]) {
      const t = having(s, across(4).node, across(4).corridor);
      const corridor = t.modules.at(-1)!;
      const index = hardpointsOf(t, corridor).findIndex((h) => h.approach);
      expect(index).toBeGreaterThanOrEqual(0);
      const fitted = fitEquipment(t, corridor, { kind: "hardpoint", index }, "radiator");
      expect(fitted).toMatchObject({ ok: false, reason: "in-approach", message: expect.stringMatching(/faces into the approach to the docking hub's east docking port/) });
      const stocked = { ...t, campaign: { ...campaign(t), cargo: { ...campaign(t).cargo, equipment: { radiator: 1 } } } };
      expect(applyCommand(stocked, { type: "queue-install", moduleId: corridor.id, mount: { kind: "hardpoint", index }, equipment: "radiator" })).toMatchObject({ ok: false, reason: "in-approach" });
      // Its other hardpoint is free.
      const other = hardpointsOf(t, corridor).findIndex((h) => !h.approach);
      expect(fitEquipment(t, corridor, { kind: "hardpoint", index: other }, "radiator").ok).toBe(true);
    }
  });

  it("must be clear for a module with docking ports to go in, naming what's in the way", () => {
    const s = having(start, far);
    expect(refusal(s, dockingNode).reason).toBe("ok");
    // A module at the very end of the way in, and one just past it.
    const lab = refusal(having(s, { type: "core-node", position: { x: 23, y: 20 }, rotation: 0 }), dockingNode);
    expect(lab).toMatchObject({ reason: "approach-blocked", message: expect.stringMatching(/east docking port needs 3 clear cells .* the core node is in the way/) });
    expect(refusal(having(s, { type: "core-node", position: { x: 24, y: 20 }, rotation: 0 }), dockingNode).reason).toBe("ok");
    // External equipment hanging in it, and an install queued into it.
    const side = having(s, { type: "corridor", position: { x: 24, y: 19 }, rotation: 0 });
    const corridor = side.modules.at(-1)!;
    const index = hardpointPositionsOf(corridor).findIndex((h) => facingCell(h).x === 23 && facingCell(h).y === 20);
    expect(index).toBeGreaterThanOrEqual(0);
    const hung = { ...side, modules: side.modules.map((m) => (m === corridor ? { ...m, hardpoints: m.hardpoints.map((h, i) => (i === index ? ("radiator" as const) : h)) } : m)) };
    expect(refusal(hung, dockingNode)).toMatchObject({ reason: "approach-blocked", message: expect.stringMatching(/the radiator is in the way/) });
    const job = { id: 1, kind: "install" as const, moduleId: corridor.id, mount: { kind: "hardpoint" as const, index }, equipment: "radiator" as const, progress: 0, duration: 100 };
    expect(refusal({ ...side, campaign: { ...campaign(side), jobs: [job] } }, dockingNode).reason).toBe("approach-blocked");
  });

  it("never overlaps another docking port's", () => {
    // Two docking nodes on one row, 7 apart and then 6: three clear cells each needs six between them.
    const other = (x: number) => having(start, far, { ...dockingNode, position: { x, y: 20 } });
    expect(refusal(other(27), dockingNode).reason).toBe("ok");
    expect(refusal(other(26), dockingNode)).toMatchObject({ reason: "approach-blocked", message: expect.stringMatching(/the approach to the docking node's west docking port is in the way/) });
  });

  it("and a Spin hub's spin envelope keep out of each other, a ship docked or not", () => {
    // A Spin hub down the column from a node: its envelope is the 9×3 cells about its ring, 2 below it.
    const hub = { type: "spin-hub", position: { x: 26, y: 18 }, rotation: 0 } as Placement;
    const joint = { type: "core-node", position: { x: 26, y: 17 }, rotation: 0 } as Placement;
    expect(refusal(having(start, joint), hub).reason).toBe("ok");
    expect(refusal(having(start, far, joint, hub), dockingNode)).toMatchObject({ reason: "approach-blocked", message: expect.stringMatching(/spin envelope is in the way/) });
    const s = having(start, joint, far, dockingNode);
    expect(refusal(s, hub)).toMatchObject({ reason: "in-spin-envelope", message: expect.stringMatching(/docking ports' approaches/) });
    expect(refusal(having(s, { type: "cargo-ship", position: { x: 21, y: 20 }, rotation: 180 }), hub).reason).toBe("in-spin-envelope");
  });

  it("shows while building: every port's, obstructed only where the module would be in the way, or something is in its own", () => {
    const red = (s: Station, p?: Placement) => keys(approachPreview(s, p).filter((c) => c.obstructed));
    expect(approachPreview(start)).toHaveLength(6);
    expect(red(start)).toEqual([]);
    expect(red(having(start, across(2).node), across(2).corridor)).toEqual(["2,0"]);
    expect(approachPreview(start, dockingNode)).toHaveLength(12);
    expect(red(having(start, far, { type: "core-node", position: { x: 23, y: 20 }, rotation: 0 }), dockingNode)).toEqual(["23,20"]);
    // A spacecraft coming to its port is what the approach is for.
    expect(red(start, { type: "cargo-ship", position: { x: 1, y: 0 }, rotation: 180 })).toEqual([]);
  });
});

describe("saves from before ships had a length (#298)", () => {
  const reload = (s: Station): Station => {
    const r = loadStation(saveStation(s));
    if (!r.ok) throw new Error(r.message);
    return r.station;
  };
  /** A corridor across the second cell out from the free docking port, joined on by nodes and a corridor round from the truss. */
  const old = having(
    start,
    { type: "core-node", position: { x: 0, y: -4 }, rotation: 0 },
    { type: "corridor", position: { x: 1, y: -4 }, rotation: 90 },
    { type: "core-node", position: { x: 1 + MODULE_TYPES.corridor.height, y: -4 }, rotation: 0 },
  );
  const x = 1 + MODULE_TYPES.corridor.height;
  const blocked = having(old, { type: "corridor", position: { x, y: -3 }, rotation: 0 }, { type: "corridor", position: { x, y: -3 + MODULE_TYPES.corridor.height }, rotation: 0 });

  it("load with something in the way, and the port still takes ships", () => {
    expect(footprintOf(blocked.modules.at(-1)!).some((c) => c.y === 0)).toBe(true);
    const s = reload(blocked);
    expect(freeDockingPorts(s)).toBe(1);
    const docked = advance(dock(s, "cargo-ship"), DOCKING_TICKS);
    expect(docked.modules.some((m) => m.type === "cargo-ship" && !m.attachment)).toBe(true);
    // The ship lies over what was there, and saves and loads again.
    expect(reload(docked).modules).toHaveLength(docked.modules.length);
  });
});
