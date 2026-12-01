import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  campaignOf,
  createCampaign,
  DOCKING_TICKS,
  LAUNCH_TRANSIT_ORBITS,
  LAUNCH_VEHICLES,
  LAUNCH_WINDOW_ORBITS,
  loadStation,
  MODULE_COSTS,
  networksOf,
  portsOf,
  saveStation,
  TICKS_PER_ORBIT,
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
const labBelow = (arrivalId = 1): Command => ({ type: "dock", arrivalId, position: { x: 1, y: 6 }, rotation: 0 });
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
    expect(applyCommand(arrived("lab"), { type: "dock", arrivalId: 7, position: { x: 1, y: 6 }, rotation: 0 })).toMatchObject({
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
    expect(at("life-support")).toEqual({ x: 1, y: 4 });
    expect(station.modules.some((m) => m.position.x === 1 && m.position.y === 0)).toBe(false);
  });

  it("joins a docked spacecraft to the networks, like any connection", () => {
    const station = createCampaign(1);
    const id = ev(station)?.id ?? 0;

    expect(sharesNetwork(station, "air", 1, id)).toBe(true);
    expect(sharesNetwork(station, "power", 1, id)).toBe(true);
  });

  it("docks spacecraft only at docking ports", () => {
    const capsule = arrived("crew-vehicle");
    // Facing up at the life support module's south port: a module port.
    expect(applyCommand(capsule, { type: "dock", arrivalId: 1, position: { x: 1, y: 6 }, rotation: 270 })).toMatchObject({
      ok: false,
      reason: "wrong-port",
      message: expect.stringMatching(/only at docking ports/),
    });
    // Facing west at the hub's east docking port.
    expect(applyCommand(capsule, { type: "dock", arrivalId: 1, position: { x: 1, y: 0 }, rotation: 180 })).toMatchObject({ ok: true });
  });

  it("joins modules only at module ports", () => {
    // A lab whose west port would meet the hub's east docking port.
    expect(applyCommand(arrived("lab"), { type: "dock", arrivalId: 1, position: { x: 1, y: -1 }, rotation: 90 })).toMatchObject({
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
