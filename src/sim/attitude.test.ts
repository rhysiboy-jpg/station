// Attitude and Shielding (#157): which side faces forward decides which module
// faces are front, flank or rear; a face is open when nothing of the station
// stands beyond it; shielding covers the face its hardpoint is on. The first
// choice is free from chapter 3; changing it costs $8M and an orbit with no
// launches or dockings.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  ATTITUDE,
  campaignOf,
  createCampaign,
  createStation,
  exposureOf,
  facesOf,
  frontShielding,
  launchWindowsAfter,
  loadStation,
  manoeuvring,
  saveStation,
  TICKS_PER_ORBIT,
  type Command,
  type CommandResult,
  type Station,
} from "./index";
import { newModule } from "./station";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const inChapter = (station: Station, chapter: number): Station => ({ ...station, campaign: { ...campaign(station), chapter } });

// Core node (1) at (0, 0); habitat (2, 2×3) below it, hardpoints west and east; life support (3, 1×2) below the habitat's east half.
const built = () =>
  run(
    createStation(),
    { type: "place", module: "habitat", position: { x: 0, y: 1 }, rotation: 0 },
    { type: "place", module: "life-support", position: { x: 1, y: 4 }, rotation: 0 },
  );
const face = (station: Station, attitude: "north" | "east" | "south" | "west", id: number, side: string) =>
  facesOf(station, attitude).find((f) => f.moduleId === id && f.side === side);

describe("module faces", () => {
  it("are front, flank or rear by the attitude", () => {
    const s = built();
    expect(face(s, "south", 2, "south")?.facing).toBe("front");
    expect(face(s, "south", 2, "north")?.facing).toBe("rear");
    expect(face(s, "south", 2, "east")?.facing).toBe("flank");
    expect(face(s, "east", 2, "east")?.facing).toBe("front");
  });

  it("are open only if nothing of the station stands beyond them on that side", () => {
    const s = built();
    // The core node's south face has the habitat beyond it; its other faces are open.
    expect(face(s, "south", 1, "south")?.open).toBe(false);
    expect(face(s, "south", 1, "north")?.open).toBe(true);
    // The life support module's north face has the habitat above it.
    expect(face(s, "south", 3, "north")?.open).toBe(false);
    // The habitat's south face is open beside the life support module, under its west half.
    expect(face(s, "south", 2, "south")?.open).toBe(true);
  });

  it("can take shielding only where the module has a hardpoint", () => {
    const s = built();
    expect(face(s, "east", 2, "east")?.shieldable).toBe(true);
    expect(face(s, "east", 2, "south")?.shieldable).toBe(false);
  });
});

describe("exposure, for the preview", () => {
  it("is each module's worst open, unshielded face", () => {
    const s = built();
    expect(exposureOf(s, "south").map((e) => [e.moduleId, e.exposure])).toEqual([
      [1, "flank"],
      [2, "front"],
      [3, "front"],
    ]);
  });

  it("falls once shielding covers the front face", () => {
    const s = built();
    expect(exposureOf(s, "east").find((e) => e.moduleId === 2)?.exposure).toBe("front");
    const shielded = run(s, { type: "fit", moduleId: 2, mount: { kind: "hardpoint", index: 1 }, equipment: "shielding" });
    expect(face(shielded, "east", 2, "east")?.shielded).toBe(true);
    expect(exposureOf(shielded, "east").find((e) => e.moduleId === 2)?.exposure).toBe("flank");
  });

  it("leaves out visiting spacecraft: the escape vehicle isn't hit", () => {
    const s = createCampaign(1);
    const ids = exposureOf(s, "north").map((e) => e.moduleId);
    expect(ids).not.toContain(5);
    expect(ids).toContain(3);
  });
});

describe("front shielding", () => {
  it("counts the open front faces and those shielded, at the station's attitude", () => {
    const s = run(inChapter(createCampaign(1), 3), { type: "set-attitude", attitude: "east" });
    const before = frontShielding(s);
    expect(before?.open).toBeGreaterThan(0);
    expect(before?.shielded).toBe(0);
    expect(before?.all).toBe(false);
    // Shielding on the habitat's east face.
    const habitat = s.modules.find((m) => m.id === 3);
    if (!habitat) throw new Error("no habitat");
    const index = 1;
    const fitted: Station = { ...s, modules: s.modules.map((m) => (m.id === 3 ? { ...m, hardpoints: m.hardpoints.map((h, i) => (i === index ? "shielding" : h)) } : m)) };
    expect(frontShielding(fitted)?.shielded).toBe(1);
    expect(frontShielding(createCampaign(1))).toBeNull();
  });
});

describe("choosing the attitude", () => {
  it("matters from chapter 3: earlier, it's refused", () => {
    expect(applyCommand(createCampaign(1), { type: "set-attitude", attitude: "east" })).toMatchObject({ ok: false, reason: "too-early" });
    expect(applyCommand(createStation(), { type: "set-attitude", attitude: "east" })).toMatchObject({ ok: false, reason: "sandbox" });
  });

  it("is free the first time, at once", () => {
    const start = inChapter(createCampaign(1), 3);
    const s = run(start, { type: "set-attitude", attitude: "east" });
    expect(campaign(s).attitude).toBe("east");
    expect(campaign(s).money).toBe(campaign(start).money);
    expect(manoeuvring(s)).toBe(false);
  });

  it(`changing it later costs $${ATTITUDE.changePrice}M and an orbit with no dockings or launches`, () => {
    const first = run(inChapter(createCampaign(1), 3), { type: "set-attitude", attitude: "east" });
    expect(applyCommand(first, { type: "set-attitude", attitude: "east" })).toMatchObject({ ok: false, reason: "same-attitude" });
    const turning = run(first, { type: "set-attitude", attitude: "north" });
    expect(campaign(turning).money).toBeCloseTo(campaign(first).money - ATTITUDE.changePrice, 9);
    expect(campaign(turning).attitude).toBe("north");
    expect(manoeuvring(turning)).toBe(true);
    expect(campaignOf(turning)?.news.at(-1)?.text).toMatch(/turning its north side forward/);
    expect(applyCommand(turning, { type: "set-attitude", attitude: "west" })).toMatchObject({ ok: false, reason: "manoeuvring" });
    expect(applyCommand(turning, { type: "dock", arrivalId: 1, position: { x: 0, y: 0 }, rotation: 0 })).toMatchObject({ ok: false, reason: "manoeuvring" });
    // A launch window inside the turn is refused; once it's done, the station is free again.
    const during = launchWindowsAfter(turning.tick, 3).find((w) => w < turning.tick + TICKS_PER_ORBIT);
    if (during !== undefined) {
      expect(applyCommand(turning, { type: "order-launch", vehicle: "light-cargo", window: during, manifest: { equipment: {}, food: 10, water: 0 } })).toMatchObject({ ok: false });
    }
    expect(manoeuvring(advance(turning, TICKS_PER_ORBIT))).toBe(false);
  });

  it("won't turn while a launch is due to lift off during the turn", () => {
    const first = run(inChapter(createCampaign(1), 3), { type: "set-attitude", attitude: "east" });
    const window = launchWindowsAfter(first.tick, 1)[0] as number;
    const booked = run(first, { type: "order-launch", vehicle: "light-cargo", window, manifest: { equipment: {}, food: 10, water: 0 } });
    const nearly = advance(booked, Math.max(0, window - booked.tick - TICKS_PER_ORBIT / 2));
    expect(applyCommand(nearly, { type: "set-attitude", attitude: "north" })).toMatchObject({ ok: false, reason: "launch-during-manoeuvre" });
  });

  it("is saved, with any turn under way; older saves have none", () => {
    const first = run(inChapter(createCampaign(1), 3), { type: "set-attitude", attitude: "east" });
    const turning = run(first, { type: "set-attitude", attitude: "north" });
    const loaded = loadStation(saveStation(turning));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(campaign(loaded.station).attitude).toBe("north");
    expect(campaign(loaded.station).manoeuvreUntil).toBe(campaign(turning).manoeuvreUntil);
    const old = loadStation(saveStation(createCampaign(1)));
    if (!old.ok) throw new Error(old.message);
    expect(campaign(old.station).attitude).toBeUndefined();
  });
});

describe("shielding on a launch", () => {
  it("comes with chapter 3", () => {
    const window = launchWindowsAfter(0, 1)[0] as number;
    const order: Command = { type: "order-launch", vehicle: "light-cargo", window, manifest: { equipment: { shielding: 1 }, food: 0, water: 0 } };
    expect(applyCommand(createCampaign(1), order)).toMatchObject({ ok: false, message: "Shielding comes with chapter 3." });
    expect(applyCommand(inChapter(createCampaign(1), 3), order).ok).toBe(true);
  });
});

describe("front shielding (#219)", () => {
  // The starting campaign: the habitat (3) has one hardpoint on its west face, facing (-1, 2).
  const start = createCampaign(1);
  const shielding = (station: Station) => frontShielding({ ...station, campaign: { ...campaign(station), attitude: "west" } });

  it("doesn't count a face whose only front hardpoint is blocked as one that could take shielding", () => {
    const airlock = { ...newModule(99, { type: "airlock", position: { x: -1, y: 2 }, rotation: 0 }) };
    const blocked: Station = { ...start, modules: [...start.modules, airlock] };
    expect(shielding(blocked)?.shieldable).toBe((shielding(start)?.shieldable ?? 0) - 1);
  });

  it("is worked out without visiting spacecraft, which come and go", () => {
    // A cargo ship at the hub's free east port, with the east side forward.
    const east = (station: Station) => frontShielding({ ...station, campaign: { ...campaign(station), attitude: "east" } });
    const ship = { ...newModule(99, { type: "cargo-ship", position: { x: 1, y: 0 }, rotation: 180 }) };
    const visited: Station = { ...start, modules: [...start.modules, ship] };
    expect(east(visited)).toEqual(east(start));
  });
});
