// Hatches (#154): closing a Hatch stops air and crew, but not power, heat or
// data; crew behind it move out first, or it won't close.
import { describe, expect, it } from "vitest";
import { jobReports } from "./jobs";
import {
  advance,
  applyCommand,
  createCampaign,
  createStation,
  hatchesOf,
  lifeSupportOf,
  loadStation,
  networksOf,
  saveStation,
  sealedApart,
  sealedOff,
  type Command,
  type CommandResult,
  type Station,
} from "./index";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);

// Core node (1); habitat (2) south of it; life support (3) south of the habitat; truss (4) east of the core.
const habitat: Command = { type: "place", module: "habitat", position: { x: 0, y: 1 }, rotation: 0 };
const lifeSupport: Command = { type: "place", module: "life-support", position: { x: 1, y: 4 }, rotation: 0 };
const truss: Command = { type: "place", module: "truss", position: { x: 1, y: 0 }, rotation: 90 };
const crew = (moduleId: number, headcount: number): Command => ({ type: "crew", moduleId, headcount });

const built = () => run(createStation(), habitat, lifeSupport, truss);
/** The hatch joining two modules. */
const between = (station: Station, x: number, y: number): string => {
  const h = hatchesOf(station).find(({ connection: { a, b } }) => new Set([a.moduleId, b.moduleId]).has(x) && new Set([a.moduleId, b.moduleId]).has(y));
  if (!h) throw new Error(`no hatch between ${x} and ${y}`);
  return h.key;
};
const toggle = (station: Station, hatch: string) => accepted(applyCommand(station, { type: "toggle-hatch", hatch }));
const airNetworkOf = (station: Station, id: number) => networksOf(station, "air").find((n) => n.moduleIds.includes(id))?.moduleIds;

describe("hatches", () => {
  it("are the connections between pressurised modules, not truss joints, and start open", () => {
    const station = built();
    expect(hatchesOf(station)).toHaveLength(2);
    expect(hatchesOf(station).every((h) => !h.closed)).toBe(true);
  });

  it("closed, stop air across their connection, but not power, heat or data", () => {
    const station = built();
    const closed = toggle(station, between(station, 2, 3));
    expect(hatchesOf(closed).filter((h) => h.closed)).toHaveLength(1);
    expect(airNetworkOf(closed, 3)).toEqual([3]);
    expect(airNetworkOf(closed, 1)).toEqual([1, 2]);
    expect(sealedOff(closed, 3)).toBe(true);
    for (const resource of ["power", "heat", "data"] as const) {
      expect(networksOf(closed, resource)).toEqual(networksOf(station, resource));
    }
  });

  it("closed, keep the air on each side apart: crew breathing on one side don't touch the other", () => {
    // Two crew in the habitat, no scrubber anywhere: CO2 builds there, and with the hatch closed none reaches the life support module.
    const station = run(built(), crew(2, 2));
    const closed = toggle(station, between(station, 2, 3));
    const later = advance(closed, 600);
    expect(lifeSupportOf(later).modules[3]?.co2).toBeCloseTo(lifeSupportOf(closed).modules[3]?.co2 ?? -1, 6);
    expect(lifeSupportOf(advance(station, 600)).modules[3]?.co2).toBeGreaterThan(lifeSupportOf(station).modules[3]?.co2 ?? 0);
  });

  it("open again at a second click", () => {
    const station = built();
    const hatch = between(station, 2, 3);
    const reopened = toggle(toggle(station, hatch), hatch);
    expect(reopened.closedHatches).toEqual([]);
    expect(airNetworkOf(reopened, 3)).toEqual([1, 2, 3]);
  });

  it("keep crew from moving between the sides", () => {
    const station = toggle(run(built(), crew(2, 2)), between(built(), 2, 3));
    expect(sealedApart(station, 2, 3)).toBe(true);
    expect(applyCommand(station, { type: "move-crew", from: 2, to: 3 })).toMatchObject({ ok: false, reason: "sealed" });
    expect(applyCommand(station, { type: "move-crew", from: 2, to: 1 }).ok).toBe(true);
  });

  it("closing, move crew on the side being sealed off out through it first", () => {
    const station = run(built(), crew(3, 2));
    const closed = toggle(station, between(station, 2, 3));
    expect(closed.modules.find((m) => m.id === 3)?.crew).toBe(0);
    expect(closed.modules.find((m) => m.id === 2)?.crew).toBe(2);
  });

  it("won't close if the crew behind it would have nowhere to go", () => {
    // Crew in the life support module, and everything beyond its hatch offline: nowhere fit to go.
    const station = run(built(), crew(3, 2));
    const nowhere: Station = { ...station, offline: [1, 2] };
    expect(applyCommand(nowhere, { type: "toggle-hatch", hatch: between(station, 2, 3) })).toMatchObject({ ok: false, reason: "no-way-out" });
  });

  it("closing, seal off the side asked for: crew there move out, crew on the other side stay", () => {
    // Crew in the habitat; sealing off the core's side leaves them where they are.
    const station = run(built(), crew(2, 2));
    const hatch = between(station, 1, 2);
    const core = accepted(applyCommand(station, { type: "toggle-hatch", hatch, seal: 1 }));
    expect(core.modules.find((m) => m.id === 2)?.crew).toBe(2);
    // Sealing off the habitat's side moves them out to the core.
    const hab = accepted(applyCommand(station, { type: "toggle-hatch", hatch, seal: 2 }));
    expect(hab.modules.find((m) => m.id === 2)?.crew).toBe(0);
    expect(hab.modules.find((m) => m.id === 1)?.crew).toBe(2);
  });

  it("are refused for a connection that isn't a hatch", () => {
    expect(applyCommand(built(), { type: "toggle-hatch", hatch: "nowhere" })).toMatchObject({ ok: false, reason: "no-such-hatch" });
  });

  it("are saved closed, and older saves load with every hatch open", () => {
    const station = built();
    const closed = toggle(station, between(station, 2, 3));
    const loaded = loadStation(saveStation(closed));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(loaded.station.closedHatches).toEqual(closed.closedHatches);
    const old = JSON.parse(saveStation(station));
    delete old.station.closedHatches;
    const older = loadStation(JSON.stringify(old));
    if (!older.ok) throw new Error(older.message);
    expect(older.station.closedHatches).toEqual([]);
  });

  it("in the campaign, leave a job beyond one waiting, with that as its reason", () => {
    const base = createCampaign(1);
    // Seal off a crewless module from every crewed one and give it a job.
    const crewed = new Set(base.modules.filter((m) => m.crew > 0).map((m) => m.id));
    const target = hatchesOf(base).find(({ connection: { a, b } }) => !crewed.has(a.moduleId) || !crewed.has(b.moduleId));
    if (!target) throw new Error("no hatch to a crewless module");
    const { a, b } = target.connection;
    const far = crewed.has(a.moduleId) ? b.moduleId : a.moduleId;
    const c = base.campaign as NonNullable<Station["campaign"]>;
    const job = { id: c.nextJobId, kind: "unload" as const, moduleId: far, progress: 0, duration: 100 };
    const withJob: Station = { ...base, campaign: { ...c, jobs: [job], nextJobId: c.nextJobId + 1 } };
    expect(jobReports(withJob)[0]).toMatchObject({ state: "working", behindHatch: false });
    const closed = accepted(applyCommand(withJob, { type: "toggle-hatch", hatch: target.key, seal: far }));
    expect(jobReports(closed)[0]).toMatchObject({ state: "waiting", behindHatch: true });
  });
});
