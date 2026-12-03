// Debris strikes and the threat budget (#158): strikes come mostly from the
// front, land only on open faces, are mostly stopped by shielding, and make
// leaks or damage equipment by the content weights; damaged equipment does
// nothing until a Repair spacewalk; the threat budget paces them from
// chapter 3, seeded and saved.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  createCampaign,
  createStation,
  DEBRIS,
  debrisStrike,
  facesOf,
  isDamaged,
  loadStation,
  powerOf,
  REPAIR_SPARES,
  saveStation,
  stepDebris,
  TICKS_PER_ORBIT,
  type Command,
  type CommandResult,
  type Station,
  type Strike,
} from "./index";
import { randomStream } from "./random";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;

// Core node (1); habitat (2) below it, a solar panel on its east hardpoint; life support (3) below the habitat's
// east half, a radiator on its east hardpoint. With no campaign, the east side faces forward.
const built = (shielded = false) =>
  run(
    createStation(),
    { type: "place", module: "habitat", position: { x: 0, y: 1 }, rotation: 0 },
    { type: "place", module: "life-support", position: { x: 1, y: 4 }, rotation: 0 },
    { type: "fit", moduleId: 2, mount: { kind: "hardpoint", index: 1 }, equipment: shielded ? "shielding" : "solar-panel" },
    { type: "fit", moduleId: 3, mount: { kind: "hardpoint", index: 0 }, equipment: shielded ? "shielding" : "radiator" },
  );

/** Many strikes on the same station, each from a fresh copy. */
function strikes(station: Station, n: number, seed = 7): Strike[] {
  const stream = randomStream(seed);
  return Array.from({ length: n }, () => debrisStrike(station, stream.draw).strike);
}
const share = (list: Strike[], test: (s: Strike) => boolean) => list.filter(test).length / list.length;

describe("a debris strike", () => {
  it("comes from the front 60% of the time, each flank 15%, the rear 10%", () => {
    const list = strikes(built(), 4000);
    expect(share(list, (s) => s.facing === "front")).toBeCloseTo(DEBRIS.sides.front, 1);
    expect(share(list, (s) => s.side === "north")).toBeCloseTo(DEBRIS.sides.flank, 1);
    expect(share(list, (s) => s.side === "south")).toBeCloseTo(DEBRIS.sides.flank, 1);
    expect(share(list, (s) => s.facing === "rear")).toBeCloseTo(DEBRIS.sides.rear, 1);
  });

  it("lands only on a face open on the side it comes from", () => {
    const station = built();
    for (const s of strikes(station, 500)) {
      if (s.moduleId === undefined) continue;
      expect(facesOf(station, "east").find((f) => f.moduleId === s.moduleId && f.side === s.side)?.open).toBe(true);
    }
  });

  it("is stopped by shielding on the face about three-quarters of the time", () => {
    const list = strikes(built(true), 4000).filter((s) => s.facing === "front" && (s.moduleId === 2 || s.moduleId === 3));
    expect(list.length).toBeGreaterThan(500);
    expect(share(list, (s) => s.outcome === "stopped")).toBeCloseTo(0.75, 1);
  });

  it("otherwise makes a small leak most often, a large one rarely, or damages equipment on the face, by the content weights", () => {
    const list = strikes(built(), 6000).filter((s) => s.facing === "front" && (s.moduleId === 2 || s.moduleId === 3));
    expect(share(list, (s) => s.outcome === "small")).toBeCloseTo(DEBRIS.outcomes.small, 1);
    expect(share(list, (s) => s.outcome === "large")).toBeCloseTo(DEBRIS.outcomes.large, 1);
    expect(share(list, (s) => s.outcome === "equipment")).toBeCloseTo(DEBRIS.outcomes.equipment, 1);
  });

  it("names the module it holes or damages; a small leak's news names only the side", () => {
    const list = strikes(built(), 400);
    expect(list.find((s) => s.outcome === "large")?.text).toMatch(/^Debris holed the (habitat|life support module|core node): a large leak/);
    expect(list.find((s) => s.outcome === "equipment")?.text).toMatch(/^Debris struck the (solar panel|radiator) on the (habitat|life support module): it's damaged/);
    expect(list.find((s) => s.outcome === "small")?.text).toMatch(/^Debris struck the station's (front|flank|rear): a small leak/);
  });
});

describe("damaged equipment", () => {
  const struck = (): Station => {
    const station = built();
    const stream = randomStream(3);
    for (;;) {
      const hit = debrisStrike(station, stream.draw);
      if (hit.strike.outcome === "equipment" && hit.strike.moduleId === 2) return hit.station;
    }
  };

  it("does nothing until repaired: a damaged solar panel makes no power", () => {
    const station = struck();
    expect(isDamaged(station, 2, 1)).toBe(true);
    // Production in sunlight, from the start of the orbit.
    expect(powerOf(station).networks[0]?.production ?? 0).toBeLessThan(powerOf(built()).networks[0]?.production ?? 0);
  });

  it("is repaired by a spacewalk that takes its spare parts; without enough, it says why", () => {
    const start = createCampaign(1);
    // The starting truss's solar panels: damage the first.
    const truss = start.modules.find((m) => m.type === "truss");
    if (!truss) throw new Error("no truss");
    const index = truss.hardpoints.findIndex((e) => e === "solar-panel");
    const damaged: Station = { ...start, damaged: [`${truss.id}:${index}`] };
    expect(applyCommand(damaged, { type: "queue-repair", moduleId: truss.id, hardpoint: index })).toMatchObject({ ok: false, reason: "no-spares" });
    const stocked: Station = { ...damaged, campaign: { ...campaign(damaged), cargo: { ...campaign(damaged).cargo, spares: 50 } } };
    const queued = run(stocked, { type: "queue-repair", moduleId: truss.id, hardpoint: index });
    expect(campaign(queued).cargo.spares).toBe(50 - (REPAIR_SPARES["solar-panel"] ?? 0));
    const job = campaign(queued).jobs[0];
    expect(job).toMatchObject({ kind: "repair" });
    // About a third of an orbit or more: a spacewalk.
    expect(job?.duration).toBeGreaterThanOrEqual(TICKS_PER_ORBIT / 3);
    const done = advance(queued, (job?.duration ?? 0) + 5);
    expect(isDamaged(done, truss.id, index)).toBe(false);
    expect(campaign(done).news.at(-1)?.text).toMatch(/solar panel on the truss segment is repaired/);
    // A save keeps a repair under way.
    const loaded = loadStation(saveStation(queued));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(campaign(loaded.station).jobs[0]).toMatchObject({ kind: "repair", spares: REPAIR_SPARES["solar-panel"] });
    expect(loaded.station.damaged).toEqual(queued.damaged);
  });

  it("taken off rather than repaired, is scrapped, not kept in the hold", () => {
    const start = createCampaign(1);
    const truss = start.modules.find((m) => m.type === "truss");
    if (!truss) throw new Error("no truss");
    const index = truss.hardpoints.findIndex((e) => e === "solar-panel");
    const damaged: Station = { ...start, damaged: [`${truss.id}:${index}`] };
    const queued = run(damaged, { type: "queue-removal", moduleId: truss.id, mount: { kind: "hardpoint", index } });
    const done = advance(queued, (campaign(queued).jobs[0]?.duration ?? 0) + 5);
    expect(done.damaged).toEqual([]);
    expect(campaign(done).cargo.equipment["solar-panel"] ?? 0).toBe(campaign(start).cargo.equipment["solar-panel"] ?? 0);
  });
});

describe("the threat budget", () => {
  /** The campaign in chapter 3 with an attitude, stepped tick by tick through debris alone, and the strikes' news. */
  function paced(station: Station, orbits: number): { station: Station; at: number[] } {
    let s = station;
    const at: number[] = [];
    for (let t = 0; t < orbits * TICKS_PER_ORBIT; t++) {
      const before = campaign(s).news.length;
      s = stepDebris({ ...s, tick: s.tick + 1 });
      if (campaign(s).news.length > before && campaign(s).news.at(-1)?.text.startsWith("Debris")) at.push(s.tick);
    }
    return { station: s, at };
  }
  const chapter3 = (seed = 1, held = false): Station => {
    const c = createCampaign(seed);
    return { ...c, campaign: { ...campaign(c), chapter: 3, attitude: "east", ...(held ? { debris: { random: 1, held: true } } : {}) } };
  };

  it("gives a strike every 4 to 6 orbits, the gap a quiet spell", () => {
    const { at } = paced(chapter3(), 40);
    expect(at.length).toBeGreaterThanOrEqual(6);
    expect(at.length).toBeLessThanOrEqual(10);
    const gaps = at.slice(1).map((t, i) => (t - (at[i] as number)) / TICKS_PER_ORBIT);
    for (const g of gaps) {
      expect(g).toBeGreaterThanOrEqual(DEBRIS.gapOrbits.min - 1e-9);
      expect(g).toBeLessThanOrEqual(DEBRIS.gapOrbits.max + 1e-9);
    }
  });

  it("can be held off", () => {
    expect(paced(chapter3(1, true), 20).at).toEqual([]);
  });

  it("brings none before chapter 3, before an attitude is chosen, or in the sandbox", () => {
    const early = createCampaign(1);
    expect(paced({ ...early, campaign: { ...campaign(early), attitude: "east" } }, 12).at).toEqual([]);
    expect(paced({ ...early, campaign: { ...campaign(early), chapter: 3 } }, 12).at).toEqual([]);
    const sandbox = stepDebris({ ...createStation(), tick: 99999 });
    expect(sandbox.campaign).toBeNull();
  });

  it("gives the same strikes for the same seed, and different ones for another", () => {
    const news = (s: Station) => campaign(s).news.map((n) => `${n.tick} ${n.text}`);
    expect(news(paced(chapter3(1), 20).station)).toEqual(news(paced(chapter3(1), 20).station));
    expect(news(paced(chapter3(1), 20).station)).not.toEqual(news(paced(chapter3(2), 20).station));
  });

  it("is saved, and carries on identically after loading", () => {
    const { station } = paced(chapter3(), 7);
    const loaded = loadStation(saveStation(station));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(campaign(loaded.station).debris).toEqual(campaign(station).debris);
    const news = (s: Station) => campaign(s).news.map((n) => `${n.tick} ${n.text}`);
    expect(news(paced(loaded.station, 10).station)).toEqual(news(paced(station, 10).station));
  });
});
