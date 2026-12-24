// Crew records (#235, ADR 0009): each crew member in the campaign has a record
// (an id, a role once roles run, when they came aboard, the module they're in)
// that follows the modules' counts. No change in play.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  createCampaign,
  createStation,
  crewMembers,
  DOCKING_TICKS,
  dockingSpots,
  HANDOVER_TICKS,
  LAUNCH_TRANSIT_ORBITS,
  LAUNCH_WINDOW_ORBITS,
  loadStation,
  saveStation,
  scientistsIn,
  TICKS_PER_ORBIT,
  tidyCrew,
  type Command,
  type CommandResult,
  type Station,
} from "./index";
import { startRoles } from "./roles";
import { crewOf } from "./station";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const WINDOW = LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT;
const rich = (): Station => ({ ...createCampaign(1), campaign: { ...campaign(createCampaign(1)), money: 1000 } });
const habitat = (station: Station) => station.modules.find((m) => m.type === "habitat");
const hub = (station: Station) => station.modules.find((m) => m.type === "docking-hub");
const inModule = (station: Station, id: number | undefined) => crewMembers(station).filter((p) => p.moduleId === id);

/** Every module's records match its headcount and, once roles run, its scientists. */
function inLine(station: Station): void {
  const members = crewMembers(station);
  expect(members).toHaveLength(crewOf(station.modules));
  for (const m of station.modules) {
    const mine = members.filter((p) => p.moduleId === m.id);
    expect(mine).toHaveLength(m.crew);
    if (station.campaign?.roles) expect(mine.filter((p) => p.role === "scientist")).toHaveLength(scientistsIn(m));
    else expect(mine.every((p) => p.role === undefined)).toBe(true);
  }
  expect(new Set(members.map((p) => p.id)).size).toBe(members.length);
}

describe("crew records (#235)", () => {
  it("start with a record for each of the starting crew, in the habitat, aboard from the start", () => {
    const station = createCampaign(1);
    inLine(station);
    expect(inModule(station, habitat(station)?.id).map((p) => ({ id: p.id, arrived: p.arrived, role: p.role }))).toEqual([
      { id: 1, arrived: 0, role: undefined },
      { id: 2, arrived: 0, role: undefined },
    ]);
    expect(crewMembers(station)[0]?.orbitsAboard).toBe(0);
    expect(crewMembers(advance(station, 3 * TICKS_PER_ORBIT))[0]?.orbitsAboard).toBe(3);
  });

  it("are never kept in the sandbox", () => {
    expect(crewMembers(createStation())).toEqual([]);
  });

  it("move with the crew: a move keeps the same people, moving the longest aboard first", () => {
    const start = createCampaign(1);
    // A newcomer in the habitat: the original two have been aboard longer.
    const grown = tidyCrew({ ...advance(start, TICKS_PER_ORBIT), modules: start.modules.map((m) => (m.type === "habitat" ? { ...m, crew: 3 } : m)) });
    const newcomer = crewMembers(grown).find((p) => p.arrived > 0);
    expect(newcomer).toMatchObject({ id: 3, arrived: grown.tick });
    const moved = run(grown, { type: "move-crew", from: habitat(grown)?.id ?? 0, to: hub(grown)?.id ?? 0 });
    inLine(moved);
    expect(inModule(moved, hub(moved)?.id).map((p) => p.id)).toEqual([1]);
    expect(crewMembers(moved).map((p) => p.id)).toEqual([1, 2, 3]);
  });

  it("follow a whole tick of the campaign unchanged when no one moves, keeping the same object", () => {
    const station = advance(createCampaign(1), 5);
    expect(tidyCrew(station)).toBe(station);
  });

  it("take on roles when roles start, and change with the player's choice, keeping the same people", () => {
    const roled = tidyCrew(startRoles(createCampaign(1)));
    inLine(roled);
    expect(crewMembers(roled).map((p) => p.role).sort()).toEqual(["engineer", "scientist"]);
    const chosen = run(roled, { type: "set-roles", scientists: 2 });
    inLine(chosen);
    expect(crewMembers(chosen).map((p) => [p.id, p.role])).toEqual([
      [1, "scientist"],
      [2, "scientist"],
    ]);
  });

  it("are given fresh to every crew member of a save from before them, and kept in saves", () => {
    const station = advance(createCampaign(1), 2 * TICKS_PER_ORBIT);
    const file = JSON.parse(saveStation(station));
    delete file.station.campaign.members;
    delete file.station.campaign.nextMemberId;
    const old = loadStation(JSON.stringify(file));
    if (!old.ok) throw new Error(old.message);
    inLine(old.station);
    expect(crewMembers(old.station).every((p) => p.arrived === station.tick)).toBe(true);
    const again = loadStation(saveStation(old.station));
    if (!again.ok) throw new Error(again.message);
    expect(campaign(again.station).members).toEqual(campaign(old.station).members);
  });
});

describe("a crew rotation, by record (#235)", () => {
  const rotation: Command = { type: "order-launch", vehicle: "crew-carrier", window: WINDOW, manifest: { equipment: {}, food: 0, water: 0, crew: 2, rotation: true } };
  let cached: Station | undefined;
  /** 2 crew grown to 4, then a rotation of 2 docked and handing over. */
  const docked = (): Station => {
    if (cached) return cached;
    const grow: Command = { type: "order-launch", vehicle: "crew-carrier", window: WINDOW, manifest: { equipment: {}, food: 0, water: 0, crew: 2 } };
    let s = advance(run(rich(), grow), WINDOW + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT);
    s = advance(run(s, { type: "dock", arrivalId: campaign(s).arrivals[0]?.id ?? 0, position: { x: 1, y: 0 }, rotation: 180 }), DOCKING_TICKS);
    // Send the old vehicle home empty, freeing its port; the newcomers move into the habitat.
    const oldVehicle = s.modules.find((m) => m.type === "crew-vehicle" && m.position.x === -1);
    s = run(s, { type: "decide-crew", decisionId: campaign(s).decisions[0]?.id ?? 0, sendHome: oldVehicle?.id ?? 0 });
    const spacecraft = s.modules.find((m) => m.type === "crew-vehicle" && m.crew > 0);
    s = run(s, { type: "move-crew", from: spacecraft?.id ?? 0, to: habitat(s)?.id ?? 0 }, { type: "move-crew", from: spacecraft?.id ?? 0, to: habitat(s)?.id ?? 0 });
    // Bring the rotation in at the window after next, docking at the free port south of the hub.
    const window = Math.ceil((s.tick + 1) / WINDOW) * WINDOW;
    s = run(s, { ...rotation, window } as Command);
    s = advance(s, window + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT - s.tick);
    cached = s;
    return s;
  };

  it("sends home those the player chose, by name, and the newcomers can't be chosen", () => {
    const here = docked();
    const arrival = campaign(here).arrivals[0];
    expect(arrival?.rotation).toBe(true);
    // Dock it at the first free port.
    const spot = dockingSpots(here, arrival?.id ?? 0)[0];
    if (!spot) throw new Error("no free docking port");
    const s = advance(run(here, { type: "dock", arrivalId: arrival?.id ?? 0, position: spot.position, rotation: spot.rotation }), DOCKING_TICKS);
    const d = campaign(s).decisions[0];
    const newcomers = crewMembers(s).filter((p) => p.arrived === Math.max(...crewMembers(s).map((x) => x.arrived)));
    expect(applyCommand(s, { type: "choose-going-home", decisionId: d?.id ?? 0, members: [newcomers[0]?.id ?? 0] })).toMatchObject({ ok: false, reason: "bad-crew" });
    expect(applyCommand(s, { type: "choose-going-home", decisionId: d?.id ?? 0, members: [1, 2, 3] })).toMatchObject({ ok: false, reason: "bad-crew" });
    // Send home the two who came second, keeping the originals.
    const second = crewMembers(s)
      .filter((p) => p.id !== 1 && p.id !== 2 && !newcomers.some((n) => n.id === p.id))
      .map((p) => p.id);
    expect(second).toHaveLength(2);
    const chosen = run(s, { type: "choose-going-home", decisionId: d?.id ?? 0, members: second });
    const done = advance(chosen, HANDOVER_TICKS);
    inLine(done);
    const ids = crewMembers(done).map((p) => p.id);
    expect(ids).toEqual(expect.arrayContaining([1, 2]));
    for (const id of second) expect(ids).not.toContain(id);
  });

  it("sends home the longest aboard when the player doesn't choose, as many as before", () => {
    const here = docked();
    const arrival = campaign(here).arrivals[0];
    const spot = dockingSpots(here, arrival?.id ?? 0)[0];
    if (!spot) throw new Error("no free docking port");
    const s = advance(run(here, { type: "dock", arrivalId: arrival?.id ?? 0, position: spot.position, rotation: spot.rotation }), DOCKING_TICKS);
    const done = advance(s, HANDOVER_TICKS);
    inLine(done);
    expect(crewOf(done.modules)).toBe(4);
    expect(crewMembers(done).map((p) => p.id)).not.toEqual(expect.arrayContaining([1]));
    expect(crewMembers(done).map((p) => p.id)).not.toEqual(expect.arrayContaining([2]));
  });
});
