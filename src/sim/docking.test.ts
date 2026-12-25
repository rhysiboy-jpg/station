import { describe, expect, it } from "vitest";
import {
  cargoSupplies,
  advance,
  applyCommand,
  campaignOf,
  CARGO_SHIP,
  checkPlacement,
  cutOffFromAir,
  cutOffFromAirOf,
  createCampaign,
  createStation,
  DOCKING_TICKS,
  dockingPortsFreeAt,
  dockingSpots,
  EQUIPMENT_COSTS,
  LAUNCH_TRANSIT_ORBITS,
  LAUNCH_VEHICLES,
  LAUNCH_WINDOW_ORBITS,
  loadStation,
  MODULE_COSTS,
  MODULE_TYPES,
  networksOf,
  portsOf,
  saveStation,
  TICKS_PER_ORBIT,
  UNLOCKS,
  unloadTicks,
  type Cargo,
  type Command,
  type CommandResult,
  type ModuleTypeId,
  type Placement,
  type Station,
} from "./index";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);
const report = (station: Station) => {
  const c = campaignOf(station);
  if (!c) throw new Error("not a campaign");
  return c;
};
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const WINDOW = LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT;

/** The starting campaign with these modules already arrived and waiting for a port. */
const arrived = (...modules: ModuleTypeId[]): Station => {
  const station = createCampaign(1);
  return {
    ...station,
    campaign: { ...campaign(station), money: 1000, arrivals: modules.map((module, i) => ({ id: i + 1, module })), nextArrivalId: modules.length + 1 },
  };
};
// The starting station: docking hub (1) at the origin, truss (2) north, habitat (3) south, life support (4)
// below it, and the escape vehicle (5) at the hub's west docking port. A lab docked at (1, 6) joins at
// the life support module's south port; a corridor at (0, -6) joins at the truss's north port.
const labBelow = (arrivalId = 1): Command => ({ type: "dock", arrivalId, position: { x: 0, y: 6 }, rotation: 0 });
const CORRIDOR_NORTH = { x: 0, y: -6 };
const lab = (station: Station) => station.modules.find((m) => m.type === "lab");
const sharesNetwork = (station: Station, resource: "power" | "air" | "data", a: number, b: number) =>
  networksOf(station, resource).some((n) => n.moduleIds.includes(a) && n.moduleIds.includes(b));

describe("ordering a module", () => {
  it("needs a vehicle that can carry one", () => {
    const manifest = { equipment: {}, food: 0, water: 0, module: "corridor" as const };
    const carrier = Object.entries(LAUNCH_VEHICLES).find(([, v]) => v.carriesModule)?.[0] as keyof typeof LAUNCH_VEHICLES;
    const rich = arrived();

    expect(applyCommand(rich, { type: "order-launch", vehicle: "medium-cargo", window: WINDOW, manifest })).toMatchObject({
      ok: false,
      reason: "no-module-room",
    });
    const ordered = run(rich, { type: "order-launch", vehicle: carrier, window: WINDOW, manifest });
    expect(report(ordered).money).toBeCloseTo(1000 - LAUNCH_VEHICLES[carrier].price - MODULE_COSTS.corridor.price, 6);
  });

  it("arrives waiting for a port, in the dock queue", () => {
    const carrier = Object.entries(LAUNCH_VEHICLES).find(([, v]) => v.carriesModule)?.[0] as keyof typeof LAUNCH_VEHICLES;
    const ordered = run(arrived(), { type: "order-launch", vehicle: carrier, window: WINDOW, manifest: { equipment: {}, food: 0, water: 0, module: "corridor" } });
    const here = advance(ordered, WINDOW + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT);

    expect(report(here).arrivals).toEqual([expect.objectContaining({ module: "corridor" })]);
  });
});

describe("docking", () => {
  it("goes to the port the player picks, checked like any placement", () => {
    expect(applyCommand(arrived("lab"), { type: "dock", arrivalId: 1, position: { x: 0, y: 0 }, rotation: 0 })).toMatchObject({
      ok: false,
      reason: "overlaps",
    });
    expect(applyCommand(arrived("lab"), { type: "dock", arrivalId: 7, position: { x: 0, y: 6 }, rotation: 0 })).toMatchObject({
      ok: false,
      reason: "no-such-arrival",
    });
    const docking = run(arrived("lab"), labBelow());
    expect(lab(docking)?.attachment).toMatchObject({ stage: "docking" });
    expect(report(docking).arrivals).toEqual([]);
  });

  it("takes about a quarter orbit, joining nothing until it's done", () => {
    const docking = run(arrived("lab"), labBelow());
    const id = lab(docking)?.id ?? 0;

    expect(DOCKING_TICKS).toBe(TICKS_PER_ORBIT / 4);
    expect(sharesNetwork(docking, "air", 1, id)).toBe(false);
    expect(lab(advance(docking, DOCKING_TICKS - 1))?.attachment?.stage).toBe("docking");
    expect(lab(advance(docking, DOCKING_TICKS))?.attachment?.stage).toBe("hook-up");
  });

  it("is one module at a time", () => {
    const one = run(arrived("lab", "corridor"), labBelow());

    expect(applyCommand(one, { type: "dock", arrivalId: 2, position: CORRIDOR_NORTH, rotation: 0 })).toMatchObject({ ok: false, reason: "docking-busy" });
  });

  it("makes the news when it's done", () => {
    const docked = advance(run(arrived("lab"), labBelow()), DOCKING_TICKS);

    expect(report(docked).news.at(-1)?.text).toMatch(/lab has docked/i);
  });
});

describe("hook-up", () => {
  it("is queued as a spacewalk once a module with slots has docked; until then only air passes", () => {
    const docked = advance(run(arrived("lab"), labBelow()), DOCKING_TICKS);
    const id = lab(docked)?.id ?? 0;

    expect(report(docked).jobs).toEqual([expect.objectContaining({ kind: "hook-up", moduleId: id, spacewalk: true })]);
    expect(sharesNetwork(docked, "air", 1, id)).toBe(true);
    expect(sharesNetwork(docked, "power", 1, id)).toBe(false);
    expect(sharesNetwork(docked, "data", 1, id)).toBe(false);
  });

  it("connects everything once its spacewalk is done", () => {
    const docked = advance(run(arrived("lab"), labBelow()), DOCKING_TICKS);
    const job = report(docked).jobs[0];
    const hooked = advance(docked, job?.duration ?? 0);
    const id = lab(hooked)?.id ?? 0;

    expect(lab(hooked)?.attachment).toBeUndefined();
    expect(sharesNetwork(hooked, "power", 1, id)).toBe(true);
    expect(report(hooked).jobs).toEqual([]);
  });

  it("isn't needed for modules without slots", () => {
    const docked = advance(run(arrived("corridor"), { type: "dock", arrivalId: 1, position: CORRIDOR_NORTH, rotation: 0 }), DOCKING_TICKS);
    const corridor = docked.modules.find((m) => m.type === "corridor");

    expect(corridor?.attachment).toBeUndefined();
    expect(report(docked).jobs).toEqual([]);
  });

  it("keeps crew out of a module that's still docking", () => {
    const docking = run(arrived("lab"), labBelow());

    expect(applyCommand(docking, { type: "move-crew", from: 3, to: lab(docking)?.id ?? 0 })).toMatchObject({ ok: false });
  });
});

describe("a campaign save", () => {
  it("keeps arrivals, docking and hook-up", () => {
    const station = advance(run(arrived("lab", "corridor"), labBelow()), DOCKING_TICKS + 10);
    const loaded = loadStation(saveStation(station));

    expect(loaded.ok && loaded.station).toEqual({ ...station, history: [] });
  });
});

describe("ports of two kinds", () => {
  const hub = (station: Station) => station.modules[0];
  const ev = (station: Station) => station.modules.find((m) => m.type === "crew-vehicle");

  it("the campaign starts from a docking hub: docking ports east and west, module ports north and south", () => {
    const station = createCampaign(1);

    expect(hub(station)?.type).toBe("docking-hub");
    expect(portsOf(hub(station) as Placement).map((p) => [p.side, p.kind])).toEqual([
      ["north", "module"],
      ["east", "docking"],
      ["south", "module"],
      ["west", "docking"],
    ]);
  });

  it("starts with the escape vehicle at the west docking port, the truss north, the habitat south and the east port free", () => {
    const station = createCampaign(1);
    const at = (type: ModuleTypeId) => station.modules.find((m) => m.type === type)?.position;

    expect(at("crew-vehicle")).toEqual({ x: -1, y: 0 });
    expect(at("truss")).toEqual({ x: 0, y: -3 });
    expect(at("habitat")).toEqual({ x: 0, y: 1 });
    expect(at("life-support")).toEqual({ x: 0, y: 4 });
    expect(station.modules.some((m) => m.position.x === 1 && m.position.y === 0)).toBe(false);
  });

  it("joins a docked spacecraft to the networks, like any connection", () => {
    const station = createCampaign(1);
    const id = ev(station)?.id ?? 0;

    expect(sharesNetwork(station, "air", 1, id)).toBe(true);
    expect(sharesNetwork(station, "power", 1, id)).toBe(true);
  });

  it("docks spacecraft only at docking ports", () => {
    const spacecraft = arrived("crew-vehicle");
    // Facing up at the life support module's south port: a module port.
    expect(applyCommand(spacecraft, { type: "dock", arrivalId: 1, position: { x: 0, y: 6 }, rotation: 270 })).toMatchObject({
      ok: false,
      reason: "wrong-port",
      message: expect.stringMatching(/only at docking ports/),
    });
    // Facing west at the hub's east docking port.
    expect(applyCommand(spacecraft, { type: "dock", arrivalId: 1, position: { x: 1, y: 0 }, rotation: 180 })).toMatchObject({ ok: true });
  });

  it("joins modules only at module ports", () => {
    // A lab whose west port would meet the hub's east docking port.
    expect(applyCommand(arrived("lab"), { type: "dock", arrivalId: 1, position: { x: 1, y: -1 }, rotation: 270 })).toMatchObject({
      ok: false,
      reason: "wrong-port",
      message: expect.stringMatching(/kept for spacecraft/),
    });
  });

  it("never lets a module block a free docking port", () => {
    // A core node off the truss's east port, then a lab below it reaching down in front of the hub's east docking port.
    const node = run(arrived("core-node", "lab"), { type: "dock", arrivalId: 1, position: { x: 1, y: -2 }, rotation: 0 });
    const joined = advance(node, DOCKING_TICKS);

    expect(applyCommand(joined, { type: "dock", arrivalId: 2, position: { x: 1, y: -1 }, rotation: 0 })).toMatchObject({
      ok: false,
      reason: "blocks-docking-port",
    });
  });

  it("can't order the docking hub or a spacecraft as a module", () => {
    const carrier = Object.entries(LAUNCH_VEHICLES).find(([, v]) => v.carriesModule)?.[0] as keyof typeof LAUNCH_VEHICLES;
    for (const module of ["docking-hub", "crew-vehicle"] as const) {
      expect(applyCommand(arrived(), { type: "order-launch", vehicle: carrier, window: WINDOW, manifest: { equipment: {}, food: 0, water: 0, module } })).toMatchObject({
        ok: false,
        reason: "bad-manifest",
      });
    }
  });

  it("can order the ordinary core node from chapter 1, as a junction", () => {
    const carrier = Object.entries(LAUNCH_VEHICLES).find(([, v]) => v.carriesModule)?.[0] as keyof typeof LAUNCH_VEHICLES;
    expect(report(arrived()).chapter).toBe(1);
    expect(applyCommand(arrived(), { type: "order-launch", vehicle: carrier, window: WINDOW, manifest: { equipment: {}, food: 0, water: 0, module: "core-node" } })).toMatchObject({ ok: true });
  });

  it("loads a campaign started before docking ports: its core node layout and escape vehicle stay whole", () => {
    const station = createCampaign(1);
    // The old start: a core node, the truss east, and the escape vehicle at the node's west port.
    const old: Station = {
      ...station,
      modules: station.modules.map((m) =>
        m.type === "docking-hub"
          ? { ...m, type: "core-node" as const }
          : m.type === "truss"
            ? { ...m, position: { x: 1, y: 0 }, rotation: 90 as const }
            : m,
      ),
    };
    const loaded = loadStation(saveStation(old));

    expect(loaded).toMatchObject({ ok: true });
    if (loaded.ok) expect(sharesNetwork(loaded.station, "air", 1, ev(loaded.station)?.id ?? 0)).toBe(true);
  });
});

describe("a cargo ship", () => {
  const load: Cargo = { food: 40, water: 20, equipment: { "lab-rack": 2, battery: 1 } };
  /** The starting campaign with a cargo ship waiting, carrying this cargo. */
  const shipWaiting = (cargo = load): Station => {
    const station = createCampaign(1);
    return { ...station, campaign: { ...campaign(station), arrivals: [{ id: 1, module: "cargo-ship", cargo }], nextArrivalId: 2 } };
  };
  const ship = (station: Station) => station.modules.find((m) => m.type === "cargo-ship");
  const dockAtSpot = (station: Station) => {
    const spot = dockingSpots(station, 1)[0];
    if (!spot) throw new Error("no free docking port");
    return run(station, { type: "dock", arrivalId: 1, position: spot.position, rotation: spot.rotation });
  };

  it("can dock only at the free docking port: the hub's east one", () => {
    expect(dockingSpots(shipWaiting(), 1)).toEqual([{ moduleId: 1, side: "east", position: { x: 1, y: 0 }, rotation: 180 }]);
    expect(dockingSpots(arrived("lab"), 1)).toEqual([]);
  });

  it("puts its food and water in the hold as soon as it has docked, and queues unloading its equipment", () => {
    const before = report(shipWaiting());
    const docking = dockAtSpot(shipWaiting());
    expect(report(docking).cargo.food).toBe(before.cargo.food); // nothing until it has docked

    const docked = advance(docking, DOCKING_TICKS);
    const c = report(docked);
    expect(c.cargo.food).toBeGreaterThan(before.cargo.food + 39);
    expect(c.cargo.equipment).toEqual({});
    expect(c.jobs).toEqual([expect.objectContaining({ kind: "unload", moduleId: ship(docked)?.id, spacewalk: false, state: "working" })]);
    expect(c.cargoShips).toEqual([expect.objectContaining({ cargo: { food: 0, water: 0, equipment: load.equipment }, leavesAt: null })]);
    expect(c.news.at(-1)?.text).toMatch(/cargo ship has docked/i);
  });

  it("says in its docking news only what it carried, spare parts and extinguishers too (#227)", () => {
    const news = (cargo: Cargo) => report(advance(dockAtSpot(shipWaiting(cargo)), DOCKING_TICKS)).news.at(-1)?.text;
    expect(news({ food: 0, water: 0, equipment: { battery: 1 } })).toBe("The cargo ship has docked: its equipment is waiting to be unloaded.");
    expect(news({ food: 0, water: 0, spares: 30, extinguishers: 2, equipment: {} })).toBe(
      "The cargo ship has docked: 30 kg of spare parts and 2 extinguishers went to the hold. It will leave shortly.",
    );
    expect(news(load)).toBe("The cargo ship has docked: 40 kg of food and 20 kg of water went to the hold, and its equipment is waiting to be unloaded.");
  });

  it("lists its supplies in words, one kind each and only those it has (#227)", () => {
    expect(cargoSupplies({ food: 40, water: 0, spares: 10, extinguishers: 1 })).toEqual(["40 kg of food", "10 kg of spare parts", "1 extinguisher"]);
    expect(cargoSupplies({ food: 0, water: 0 })).toEqual([]);
  });

  it("takes crew time to unload, by the mass of its equipment", () => {
    const light = unloadTicks({ battery: 1 });
    const heavy = unloadTicks({ "lab-rack": 2, battery: 1 });

    expect(heavy).toBeGreaterThan(light);
    expect(heavy).toBe(Math.round((2 * EQUIPMENT_COSTS["lab-rack"].mass + EQUIPMENT_COSTS.battery.mass) * CARGO_SHIP.unloadTicksPerKg));
  });

  it("moves its equipment to the hold when unloaded, then leaves, freeing the docking port", () => {
    const docked = advance(dockAtSpot(shipWaiting()), DOCKING_TICKS);
    const job = report(docked).jobs[0];
    const unloaded = advance(docked, job?.duration ?? 0);

    expect(report(unloaded).cargo.equipment).toEqual(load.equipment);
    expect(report(unloaded).news.at(-1)?.text).toMatch(/unloaded/i);
    expect(ship(unloaded)).toBeDefined();

    const gone = advance(unloaded, CARGO_SHIP.leaveTicks);
    expect(ship(gone)).toBeUndefined();
    expect(report(gone).cargoShips).toEqual([]);
    expect(report(gone).news.at(-1)?.text).toMatch(/has left/i);
    const another = { ...gone, campaign: { ...campaign(gone), arrivals: [{ id: 1, module: "cargo-ship" as const }] } };
    expect(dockingSpots(another, 1)).toHaveLength(1);
  });

  it("with no equipment aboard, leaves soon after docking, with no unloading", () => {
    const docked = advance(dockAtSpot(shipWaiting({ food: 40, water: 0, equipment: {} })), DOCKING_TICKS);

    expect(report(docked).jobs).toEqual([]);
    expect(ship(advance(docked, CARGO_SHIP.leaveTicks))).toBeUndefined();
  });

  it("can't have its unloading cancelled", () => {
    const docked = advance(dockAtSpot(shipWaiting()), DOCKING_TICKS);

    expect(applyCommand(docked, { type: "cancel-job", jobId: report(docked).jobs[0]?.id ?? 0 })).toMatchObject({ ok: false, reason: "unload-needed" });
  });

  it("is saved, cargo, unloading and all", () => {
    const station = advance(dockAtSpot(shipWaiting()), DOCKING_TICKS + 10);
    const loaded = loadStation(saveStation(station));

    expect(loaded.ok && loaded.station).toEqual({ ...station, history: [] });
  });
});

describe("a crew spacecraft's cargo", () => {
  it("goes to the hold, equipment and all, when it has docked", () => {
    const base = createCampaign(1);
    const station: Station = {
      ...base,
      campaign: { ...campaign(base), arrivals: [{ id: 1, module: "crew-vehicle", crew: 1, cargo: { food: 30, water: 0, equipment: { antenna: 1 } } }], nextArrivalId: 2 },
    };
    const spot = dockingSpots(station, 1)[0];
    if (!spot) throw new Error("no free docking port");
    const docked = advance(run(station, { type: "dock", arrivalId: 1, ...spot }), DOCKING_TICKS);

    expect(report(docked).cargo.equipment).toEqual({ antenna: 1 });
    expect(report(docked).jobs).toEqual([]);
  });
});

describe("a pressurised module joined only through truss", () => {
  // A lab at the truss's middle west port: truss carries no air.
  const offTruss = { type: "lab" as const, position: { x: -2, y: -2 }, rotation: 90 as const };

  it("is a placement the game allows, but warns of: no air reaches it", () => {
    const station = arrived("lab");

    expect(checkPlacement(station, offTruss)).toEqual({ ok: true });
    expect(cutOffFromAir(station, offTruss)).toBe(true);
    expect(cutOffFromAir(station, { type: "lab", position: { x: 0, y: 6 }, rotation: 0 })).toBe(false);
    expect(cutOffFromAir(station, { type: "truss", position: { x: 0, y: -6 }, rotation: 0 })).toBe(false);
  });

  it("is named as cut off from the station's air once it has docked", () => {
    // The truss's west radiator hangs where the lab goes: it's off first (Rule E2a, #213).
    const bare = { ...arrived("lab"), modules: arrived("lab").modules.map((m) => (m.type === "truss" ? { ...m, hardpoints: m.hardpoints.map((h, i) => (i === 3 ? null : h)) } : m)) };
    const docked = advance(run(bare, { type: "dock", arrivalId: 1, position: offTruss.position, rotation: offTruss.rotation }), DOCKING_TICKS);

    expect(cutOffFromAirOf(docked)).toEqual([lab(docked)?.id]);
    expect(cutOffFromAirOf(createCampaign(1))).toEqual([]);
  });
});

describe("when docking ports run out", () => {
  const load: Cargo = { food: 40, water: 0, equipment: { "lab-rack": 2 } };
  /** A cargo ship docked at the hub's east port and being unloaded, and a second one waiting in orbit. */
  let cached: Station | undefined;
  const busy = () => {
    if (cached) return cached;
    const base = createCampaign(1);
    const two: Station = {
      ...base,
      campaign: { ...campaign(base), arrivals: [{ id: 1, module: "cargo-ship", cargo: load }, { id: 2, module: "cargo-ship", cargo: load }], nextArrivalId: 3 },
    };
    const spot = dockingSpots(two, 1)[0];
    if (!spot) throw new Error("no free docking port");
    cached = advance(run(two, { type: "dock", arrivalId: 1, ...spot }), DOCKING_TICKS);
    return cached;
  };
  const ship = (station: Station) => station.modules.find((m) => m.type === "cargo-ship");

  it("a spacecraft waits in orbit, cargo and all, for as long as it takes", () => {
    const later = advance(busy(), 1);

    expect(dockingSpots(later, 2)).toEqual([]);
    expect(report(later).arrivals).toEqual([expect.objectContaining({ id: 2, cargo: load })]);
  });

  it("a docked cargo ship can be sent home early, losing what isn't unloaded, freeing its port", () => {
    const station = busy();
    const sent = run(station, { type: "send-home", moduleId: ship(station)?.id ?? 0 });

    expect(ship(sent)).toBeUndefined();
    expect(report(sent).jobs).toEqual([]);
    expect(report(sent).cargo.equipment).toEqual({});
    expect(report(sent).news.at(-1)?.text).toMatch(/sent home early, with 2 pieces/);
    expect(dockingSpots(sent, 2)).toHaveLength(1);
  });

  it("only a docked cargo ship, with no crew aboard, can be sent home", () => {
    const station = busy();
    const id = ship(station)?.id ?? 0;
    const ev = station.modules.find((m) => m.type === "crew-vehicle")?.id ?? 0;

    expect(applyCommand(station, { type: "send-home", moduleId: ev })).toMatchObject({ ok: false, reason: "not-a-cargo-ship" });
    const crewed = { ...station, modules: station.modules.map((m) => (m.id === id ? { ...m, crew: 1 } : m)) };
    expect(applyCommand(crewed, { type: "send-home", moduleId: id })).toMatchObject({ ok: false, reason: "crew-aboard" });
  });

  it("the planner can tell how many docking ports will be free when a launch arrives", () => {
    const station = busy();
    const job = report(station).jobs[0];
    const leaves = station.tick + (job ? job.duration - job.progress : 0) + CARGO_SHIP.leaveTicks;

    // One ship docked, one waiting: none free now, nor once the docked one leaves (the waiting one takes it).
    expect(dockingPortsFreeAt(station, station.tick)).toBe(0);
    expect(dockingPortsFreeAt(station, leaves)).toBe(0);
    // With nothing waiting, the port comes free when the docked ship is due to leave.
    const alone = { ...station, campaign: { ...campaign(station), arrivals: [] } };
    expect(dockingPortsFreeAt(alone, leaves - 1)).toBe(0);
    expect(dockingPortsFreeAt(alone, leaves)).toBe(1);
    expect(dockingPortsFreeAt(createCampaign(1), 0)).toBe(1);
    // A rotation's old escape vehicle goes home once the handover is done, freeing its port (#223).
    const start = createCampaign(1);
    const handover = { ...start, campaign: { ...campaign(start), decisions: [{ id: 1, newVehicleId: 99, rotation: { crew: 2, handoverUntil: 500, leaving: null } }] } };
    expect(dockingPortsFreeAt(handover, 499)).toBe(1);
    expect(dockingPortsFreeAt(handover, 500)).toBe(2);
  });
});

describe("the docking node", () => {
  it("is developed as an unlock from chapter 2, and only then can be ordered", () => {
    const carrier = Object.entries(LAUNCH_VEHICLES).find(([, v]) => v.carriesModule)?.[0] as keyof typeof LAUNCH_VEHICLES;
    const order: Command = { type: "order-launch", vehicle: carrier, window: WINDOW, manifest: { equipment: {}, food: 0, water: 0, module: "docking-node" } };
    expect(applyCommand(arrived(), { type: "develop", unlock: "docking-node" })).toMatchObject({ ok: false, reason: "locked" });

    const two = { ...arrived(), campaign: { ...campaign(arrived()), chapter: 2 } };
    expect(applyCommand(two, order)).toMatchObject({ ok: false, reason: "not-unlocked" });
    const developed = advance(run(two, { type: "develop", unlock: "docking-node" }), UNLOCKS["docking-node"].orbits * TICKS_PER_ORBIT);
    expect(applyCommand(developed, { ...order, window: report(developed).windows[0] ?? 0 })).toMatchObject({ ok: true });
  });

  it("joins at a module port and offers two more docking ports", () => {
    const docked = advance(run(arrived("docking-node"), { type: "dock", arrivalId: 1, position: { x: 0, y: 6 }, rotation: 0 }), DOCKING_TICKS);
    const node = docked.modules.find((m) => m.type === "docking-node");
    const waiting = { ...docked, campaign: { ...campaign(docked), arrivals: [{ id: 9, module: "cargo-ship" as const }] } };

    expect(node?.attachment).toBeUndefined();
    expect(dockingSpots(waiting, 9).map((s) => [s.moduleId, s.side])).toEqual([
      [1, "east"],
      [node?.id, "east"],
      [node?.id, "west"],
    ]);
    // A docking port can't take a module: not a corridor at the node's east port.
    const corridor = { ...docked, campaign: { ...campaign(docked), arrivals: [{ id: 8, module: "corridor" as const }] } };
    expect(applyCommand(corridor, { type: "dock", arrivalId: 8, position: { x: 1, y: 6 }, rotation: 90 })).toMatchObject({
      ok: false,
      reason: "wrong-port",
    });
  });
});

describe("the docking node and escape vehicle in the sandbox", () => {
  // A core node with a docking node north of it, joined at its south module port.
  const withNode = (): Station => run(createStation(), { type: "place", module: "docking-node", position: { x: 0, y: -1 }, rotation: 0 });

  it("places a docking node, and an escape vehicle at its docking port but not at a module port", () => {
    const station = withNode();
    expect(applyCommand(station, { type: "place", module: "crew-vehicle", position: { x: 1, y: 0 }, rotation: 180 })).toMatchObject({
      ok: false,
      reason: "wrong-port",
    });
    const placed = run(station, { type: "place", module: "crew-vehicle", position: { x: 1, y: -1 }, rotation: 180 });
    expect(placed.modules.map((m) => m.type)).toEqual(["core-node", "docking-node", "crew-vehicle"]);
  });

  it("caps crew at the escape vehicles' seats once one is placed, and not before", () => {
    // Two habitats (8 beds) in a column south of the core node.
    const beds = run(
      withNode(),
      { type: "place", module: "habitat", position: { x: 0, y: 1 }, rotation: 0 },
      { type: "place", module: "habitat", position: { x: 0, y: 4 }, rotation: 0 },
    );
    const [first, second] = beds.modules.filter((m) => m.type === "habitat").map((m) => m.id);
    const fill = (s: Station) => run(s, { type: "crew", moduleId: first ?? 0, headcount: 4 });

    // No escape vehicle: beds alone cap the crew, so 5 is fine.
    expect(applyCommand(fill(beds), { type: "crew", moduleId: second ?? 0, headcount: 1 })).toMatchObject({ ok: true });
    // One escape vehicle (4 seats): the fifth is refused, for seats.
    const vehicle = fill(run(beds, { type: "place", module: "crew-vehicle", position: { x: 1, y: -1 }, rotation: 180 }));
    expect(MODULE_TYPES["crew-vehicle"].seats).toBe(4);
    expect(applyCommand(vehicle, { type: "crew", moduleId: second ?? 0, headcount: 1 })).toMatchObject({ ok: false, reason: "no-seats" });
  });

  it("keeps the escape vehicle out of the campaign's orders, while the docking node stays orderable once developed", () => {
    expect(MODULE_TYPES["crew-vehicle"]).toMatchObject({ buildable: true, orderable: false });
    expect(MODULE_TYPES["docking-node"]).toMatchObject({ buildable: true, orderable: true });
  });
});

// Rule E2a: external equipment takes the cell it faces, so nothing docks there (#213).
describe("docking where equipment hangs", () => {
  // The truss's east solar panel hangs at (1, -3); its free east hardpoint at (0, -1) faces (1, -1).
  const overPanel: Command = { type: "dock", arrivalId: 1, position: { x: 1, y: -3 }, rotation: 270 };
  const panelInstall: Command = { type: "queue-install", moduleId: 2, equipment: "solar-panel", mount: { kind: "hardpoint", index: 2 } };
  const withPanel = (s: Station): Station => ({ ...s, campaign: { ...campaign(s), cargo: { ...campaign(s).cargo, equipment: { "solar-panel": 2 } } } });

  it("is refused with a reason", () => {
    expect(applyCommand(arrived("lab"), overPanel)).toMatchObject({ ok: false, reason: "buries-equipment" });
  });

  it("is refused where an install is queued to hang equipment, and allowed again once it's cancelled", () => {
    // The east solar panel off the truss, and queued to go back on.
    const bare = withPanel(arrived("lab"));
    const off = { ...bare, modules: bare.modules.map((m) => (m.id === 2 ? { ...m, hardpoints: m.hardpoints.map((h, i) => (i === 0 ? null : h)) } : m)) };
    expect(applyCommand(off, overPanel).ok).toBe(true);
    const queued = run(off, { ...panelInstall, mount: { kind: "hardpoint", index: 0 } } as Command);
    expect(applyCommand(queued, overPanel)).toMatchObject({ ok: false, reason: "buries-equipment" });
    const cancelled = run(queued, { type: "cancel-job", jobId: campaign(queued).jobs[0]?.id ?? 0 });
    expect(applyCommand(cancelled, overPanel).ok).toBe(true);
  });

  it("can't take two installs into one cell, and an install whose cell was taken goes back to the hold", () => {
    // A second truss east of the first: its west hardpoint at (2, -1) faces the same cell, (1, -1).
    const start = createCampaign(1);
    const base: Station = { ...start, campaign: { ...campaign(start), cargo: { ...campaign(start).cargo, equipment: { radiator: 2 } } } };
    const second = { ...(base.modules[1] as Station["modules"][number]), id: 9, position: { x: 2, y: -3 }, hardpoints: [null, null, null, null] };
    const twin: Station = { ...base, modules: [...base.modules, second], nextModuleId: 10 };
    const queued = run(twin, { ...panelInstall, equipment: "radiator" } as Command);
    expect(applyCommand(queued, { type: "queue-install", moduleId: 9, equipment: "radiator", mount: { kind: "hardpoint", index: 3 } })).toMatchObject({ ok: false, reason: "blocked" });

    // As an older save might have it: the cell filled after the install was queued.
    const taken = { ...queued, modules: queued.modules.map((m) => (m.id === 9 ? { ...m, hardpoints: [null, null, null, "radiator" as const] } : m)) };
    const done = advance(taken, (campaign(taken).jobs[0]?.duration ?? 0) * 4 + 10);
    expect(done.modules.find((m) => m.id === 2)?.hardpoints[2]).toBeNull();
    expect(campaign(done).cargo.equipment["radiator"]).toBe(2);
    expect(campaign(done).news.at(-1)?.text).toMatch(/back in the hold/);
  });
});
