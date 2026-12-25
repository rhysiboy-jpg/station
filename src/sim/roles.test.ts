// Crew roles (#172): from chapter 5 each crew member is a scientist or an
// engineer. Scientists run lab racks faster; engineers do upkeep faster;
// either does any work. The sandbox has no roles.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  CHAPTERS,
  contractById,
  createCampaign,
  createStation,
  CREW_ROLES,
  crewByRole,
  loadStation,
  saveStation,
  scientistsIn,
  type Command,
  type CommandResult,
  type EquipmentTypeId,
  type PlacedModule,
  type Station,
} from "./index";
import { openingIfMissed, stepChapters } from "./chapters";
import { dockModule, dockingSpots, finishRotations } from "./docking";
import { jobAssignments } from "./jobs";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const HABITAT = 3;
const LAB = 6;
const habitat = (station: Station) => station.modules.find((m) => m.id === HABITAT) as PlacedModule;

/** A campaign that has just opened chapter 5. */
function opened(seed = 1): Station {
  const c = createCampaign(seed);
  return stepChapters({ ...c, campaign: { ...campaign(c), chapter: 4, milestonesMet: CHAPTERS[3]?.milestones.map((_, i) => i) ?? [] } });
}

/** The starting campaign with roles chosen: this many of the habitat's two crew are scientists. */
function withRoles(scientists: number, station = createCampaign(1)): Station {
  return {
    ...station,
    modules: station.modules.map((m) => (m.id === HABITAT ? { ...m, scientists } : m)),
    campaign: { ...campaign(station), roles: { scientists, chosen: true } },
  };
}

/** A lab of two racks with both crew in it, running a research contract in its first rack. */
function withLab(roles: boolean): Station {
  const base = createCampaign(1);
  const lab: PlacedModule = {
    id: LAB,
    type: "lab",
    position: { x: 0, y: 6 },
    rotation: 0,
    slots: ["lab-rack", "lab-rack", null, null] as (EquipmentTypeId | null)[],
    hardpoints: [null, null],
    crew: 2,
    ...(roles ? { scientists: 1 } : {}),
  };
  const modules = [...base.modules.map((m) => (m.id === HABITAT ? { ...m, crew: 0 } : m)), lab];
  const c = { ...campaign(base), board: [{ offerId: 99, contract: contractById("cool-flames") }], ...(roles ? { roles: { scientists: 1, chosen: true } } : {}) };
  const s = run({ ...base, modules, nextModuleId: LAB + 1, campaign: c }, { type: "accept-contract", offerId: 99 });
  return run(s, { type: "assign-experiment", contractId: campaign(s).contracts[0]?.id ?? 0, rack: { moduleId: LAB, slot: 0 } });
}
const progressOf = (station: Station) => campaign(station).contracts[0]?.experiment?.progressTicks ?? 0;

describe("crew roles", () => {
  it("begin with chapter 5: half the crew are scientists until the player chooses; earlier chapters and the sandbox have none", () => {
    expect(createCampaign(1).campaign?.roles).toBeUndefined();
    expect(createStation().campaign ?? undefined).toBeUndefined();
    const station = opened();
    expect(campaign(station).chapter).toBe(5);
    expect(campaign(station).roles).toEqual({ scientists: 1, chosen: false });
    expect(crewByRole(station)).toEqual({ scientists: 1, engineers: 1 });
    expect(scientistsIn(habitat(station))).toBe(1);
  });

  it("are chosen once, with set-roles: between none and the whole crew", () => {
    const station = opened();
    expect(applyCommand(station, { type: "set-roles", scientists: 3 })).toMatchObject({ ok: false, reason: "bad-headcount" });
    expect(applyCommand(createCampaign(1), { type: "set-roles", scientists: 1 })).toMatchObject({ ok: false, reason: "no-roles" });
    const chosen = run(station, { type: "set-roles", scientists: 2 });
    expect(campaign(chosen).roles).toEqual({ scientists: 2, chosen: true });
    expect(crewByRole(chosen)).toEqual({ scientists: 2, engineers: 0 });
    expect(applyCommand(chosen, { type: "set-roles", scientists: 0 })).toMatchObject({ ok: false, reason: "chosen" });
  });

  it("run a scientist-tended rack a quarter faster", () => {
    const ticks = 8;
    expect(progressOf(advance(withLab(false), ticks))).toBe(ticks);
    expect(progressOf(advance(withLab(true), ticks))).toBeCloseTo(ticks * (1 + CREW_ROLES.scientistRackBoost), 9);
  });

  it("do upkeep a quarter faster with an engineer, at the usual pace with only scientists", () => {
    const search = (scientists: number) => {
      const s = run(withRoles(scientists), { type: "queue-find-leak", moduleId: HABITAT });
      return campaign(advance(s, 4)).jobs[0]?.progress;
    };
    expect(search(1)).toBeCloseTo(4 * (1 + CREW_ROLES.engineerJobBoost), 9);
    expect(search(2)).toBe(4);
    // Without roles, nobody's faster.
    const plain = run(createCampaign(1), { type: "queue-find-leak", moduleId: HABITAT });
    expect(campaign(advance(plain, 4)).jobs[0]?.progress).toBe(4);
  });

  it("send an engineer to a job when one can reach it, leaving scientists to their racks", () => {
    const s = run(withRoles(1), { type: "queue-find-leak", moduleId: HABITAT });
    const { busy, busyScientists, engineered } = jobAssignments(s);
    expect(busy[HABITAT]).toBe(1);
    expect(busyScientists[HABITAT]).toBeUndefined();
    expect(engineered.size).toBe(1);
  });

  it("move by role: an engineer unless a scientist is asked for, and only one who's there", () => {
    const station = withRoles(1);
    const engineer = run(station, { type: "move-crew", from: HABITAT, to: 4 });
    expect(scientistsIn(habitat(engineer))).toBe(1);
    expect(engineer.modules.find((m) => m.id === 4)?.scientists ?? 0).toBe(0);
    const scientist = run(station, { type: "move-crew", from: HABITAT, to: 4, role: "scientist" });
    expect(scientistsIn(habitat(scientist))).toBe(0);
    expect(scientist.modules.find((m) => m.id === 4)?.scientists).toBe(1);
    expect(applyCommand(withRoles(0), { type: "move-crew", from: HABITAT, to: 4, role: "scientist" })).toMatchObject({ ok: false, reason: "no-such-role" });
  });

  it("keep crew roles wherever crew are moved, labs first", () => {
    const station = withRoles(1);
    // Crew moved by something that knows nothing of roles: the scientist stays a scientist.
    const moved = advance({ ...station, modules: station.modules.map((m) => (m.id === HABITAT ? { ...m, crew: 1, scientists: 1 } : m.id === 4 ? { ...m, crew: 1 } : m)) }, 1);
    expect(crewByRole(moved)).toEqual({ scientists: 1, engineers: 1 });
    const shifted = advance({ ...station, modules: station.modules.map((m) => (m.id === HABITAT ? { ...m, crew: 0, scientists: 0 } : m.id === 4 ? { ...m, crew: 2 } : m)) }, 1);
    expect(crewByRole(shifted)).toEqual({ scientists: 1, engineers: 1 });
    expect(shifted.modules.find((m) => m.id === 4)?.scientists).toBe(1);
  });

  it("come with new crew: a launch's scientists are some of its crew, and join the station when it docks", () => {
    const station = withRoles(1);
    const manifest = { equipment: {}, food: 0, water: 0, crew: 2, scientists: 3 };
    expect(applyCommand({ ...station, campaign: { ...campaign(station), money: 500 } }, { type: "order-launch", vehicle: "crew-carrier", window: 1, manifest })).toMatchObject({ ok: false, reason: "bad-manifest" });
    const arriving: Station = { ...station, campaign: { ...campaign(station), arrivals: [{ id: 1, module: "crew-vehicle", crew: 2, scientists: 1 }] } };
    const spot = dockingSpots(arriving, 1)[0];
    if (!spot) throw new Error("no spot");
    const docked = dockModule(arriving, 1, spot.position, spot.rotation);
    if (!docked.ok) throw new Error(docked.message);
    expect(campaign(docked.station).roles?.scientists).toBe(2);
    expect(crewByRole(docked.station)).toEqual({ scientists: 2, engineers: 2 });
  });

  it("go home on a rotation engineers first; scientists only when they're the ones aboard the old vehicle, or all that's left", () => {
    const spacecraft: PlacedModule = { id: 9, type: "crew-vehicle", position: { x: 20, y: 20 }, rotation: 0, slots: [], hardpoints: [], crew: 2 };
    const rotating = (crew: number) => {
      const s = withRoles(1);
      return { ...s, modules: [...s.modules, spacecraft], campaign: { ...campaign(s), decisions: [{ id: 1, newVehicleId: 9, rotation: { crew, handoverUntil: 0, leaving: 5 } }] } };
    };
    const one = finishRotations(rotating(1)).station;
    expect(scientistsIn(habitat(one))).toBe(1);
    expect(campaign(one).roles?.scientists).toBe(1);
    const two = finishRotations(rotating(2)).station;
    expect(habitat(two).crew).toBe(0);
    expect(campaign(two).roles?.scientists).toBe(0);
  });

  it("are saved and loaded; a save already in chapter 5 from before roles gets them once", () => {
    const station = run(opened(), { type: "set-roles", scientists: 2 });
    const result = loadStation(saveStation(station));
    if (!result.ok) throw new Error("didn't load");
    const loaded = result.station;
    expect(campaign(loaded).roles).toEqual({ scientists: 2, chosen: true });
    expect(scientistsIn(habitat(loaded))).toBe(2);
    const { roles: _none, ...older } = campaign(opened());
    const missed = openingIfMissed({ ...opened(), modules: opened().modules.map(({ scientists: _s, ...m }) => m), campaign: older });
    expect(campaign(missed).roles).toEqual({ scientists: 1, chosen: false });
  });

  it("meet chapter 5's milestone with 2 scientists and 2 engineers aboard", () => {
    const station = withRoles(1, opened());
    const index = CHAPTERS[4]?.milestones.findIndex((m) => m.kind === "crewRoles") ?? -1;
    expect(campaign(advance(station, 1)).milestonesMet).not.toContain(index);
    const four = { ...station, modules: station.modules.map((m) => (m.id === HABITAT ? { ...m, crew: 4, scientists: 2 } : m)), campaign: { ...campaign(station), roles: { scientists: 2, chosen: true } } };
    expect(campaign(advance(four, 1)).milestonesMet).toContain(index);
  });
});
