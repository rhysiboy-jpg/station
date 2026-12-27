// Crew react to trouble (#390): hurrying to a fire and to shelter, away from flames, and still by the door in smoke or bad air.
import { describe, expect, it } from "vitest";
import { createCampaign, newCrossing, readyMadeStation, stationReadings, withFire, type Station } from "../sim";
import { badAir, bodyOf, bodyWide, crewScene, flamesIn, type CrewFigure } from "./crewLook";
import { change, following, run, watch } from "./crewMotion.testkit";
import { doorwaysOf } from "./crewWays";
import type { Point, Rect } from "./geometry";

const [HUB, HABITAT, VEHICLE] = [1, 3, 5];
const start = createCampaign(1);
const four: Station = { ...change(start, HABITAT, { crew: 4 }), campaign: { ...start.campaign!, cargo: { ...start.campaign!.cargo, extinguishers: 4 }, members: [1, 2, 3, 4].map((id) => ({ id, arrived: 0, moduleId: HABITAT })) } };
const next = (s: Station, by = 1): Station => ({ ...s, tick: s.tick + by });
const habitat = (s: Station) => s.modules.find((m) => m.id === HABITAT)!;
const burning = (size: "small" | "large"): Station => {
  const s = withFire(four, HABITAT);
  return { ...s, fires: s.fires.map((f) => ({ ...f, size })) };
};
const smoky: Station = { ...four, air: { ...four.air, [HABITAT]: { o2: 30, co2: 0, ...four.air[HABITAT], smoke: 100 } } };
const gap = (p: Point, r: Rect) => Math.hypot(Math.max(r.x - p.x, 0, p.x - r.x - r.w), Math.max(r.y - p.y, 0, p.y - r.y - r.h));
const toFlames = (b: Pick<CrewFigure, "x" | "y" | "heading" | "size">, flames: Rect) => Math.min(...bodyOf(b).map((p) => gap(p, flames))) - bodyWide(b.size);

describe("a fire", () => {
  it("has nobody rest near its flames, however large, wherever it is", () => {
    for (const size of ["small", "large"] as const) {
      const s = burning(size);
      const flames = flamesIn(s, habitat(s))!;
      const motion = following(s);
      let seen = 0;
      watch(motion, 60, 1, (bodies) => {
        if (motion.whereabouts().travelling > 0) return;
        for (const b of bodies) expect(toFlames(b, flames)).toBeGreaterThan(3);
        seen++;
      });
      expect(seen).toBeGreaterThan(50);
      expect(motion.bodies(false)).toHaveLength(4);
    }
    // And in every room of a big station.
    const big = readyMadeStation();
    for (const m of big.modules.filter((x) => x.crew > 0)) {
      const s = withFire(big, m.id);
      const flames = flamesIn(s, m)!;
      for (const f of crewScene(s).figures.filter((x) => x.moduleId === m.id)) expect(toFlames(f, flames), m.type).toBeGreaterThanOrEqual(6.9);
    }
  });

  it("is hurried to by whoever fights it, who works right by it but not in it", () => {
    const elsewhere = change(four, HABITAT, { crew: 2 });
    const s0: Station = { ...change(elsewhere, HUB, { crew: 2 }), campaign: { ...four.campaign!, members: four.campaign!.members.map((p) => (p.id > 2 ? { ...p, moduleId: HUB } : p)) } };
    const alight = withFire(change(s0, HABITAT, { crew: 2 }), HABITAT);
    const fought = next(run(alight, { type: "queue-fight-fire", moduleId: HABITAT }));
    const fighters = crewScene(fought).figures.filter((f) => f.jobId !== undefined);
    expect(fighters.length).toBeGreaterThan(0);
    const flames = flamesIn(fought, habitat(fought))!;
    for (const f of fighters) {
      expect(f.hurry).toBe(true);
      expect(toFlames(f, flames)).toBeGreaterThanOrEqual(0);
      expect(toFlames(f, flames)).toBeLessThan(16);
    }
    for (const f of crewScene(fought).figures.filter((x) => x.moduleId === HABITAT && x.jobId === undefined)) expect(toFlames(f, flames)).toBeGreaterThanOrEqual(6.9);
  });
});

describe("smoke or bad air", () => {
  it("has crew by the door, holding still, and hurrying there", () => {
    expect(badAir(smoky, habitat(smoky))).toBe(true);
    const door = doorwaysOf(smoky).get(HABITAT)!.map((d) => d.at);
    const motion = following(four);
    watch(motion, 30);
    motion.follow(next(smoky), false);
    watch(motion, 6);
    const there = motion.bodies(false);
    const far = there.map((b) => Math.min(...door.map((d) => Math.hypot(b.x - d.x, b.y - d.y))));
    for (const d of far) expect(d).toBeLessThan(50);
    expect(motion.whereabouts().travelling).toBe(0);
    watch(motion, 60, 1, (bodies) => {
      for (const [i, b] of bodies.entries()) expect([b.x, b.y]).toEqual([there[i]!.x, there[i]!.y]);
    });
    expect(motion.turns()).toEqual([]);
    // Once it clears, they get about again.
    motion.follow(next(four, 2), false);
    let glides = 0;
    watch(motion, 40, 1, () => (glides += motion.whereabouts().travelling));
    expect(glides).toBeGreaterThan(0);
  });

  it("counts what the player is warned of: smoke at once, the rest in the red", () => {
    const thin: Station = { ...four, pressure: { ...four.pressure, [HABITAT]: 20 } };
    expect(badAir(thin, habitat(thin))).toBe(true);
    expect(badAir(four, habitat(four))).toBe(false);
    expect(stationReadings(smoky).lifeSupport.modules[HABITAT]!.smoke).toBeGreaterThan(0);
  });

  it("wakes whoever is asleep", () => {
    const motion = following(four);
    for (let i = 0; i < 600 && !motion.turns().some((t) => t.kind === "sleep"); i++) watch(motion, 1);
    expect(motion.turns().length).toBeGreaterThan(0);
    motion.follow(next(smoky), false);
    expect(motion.turns()).toEqual([]);
  });
});

describe("sheltering", () => {
  const c = start.campaign!;
  const warned: Station = { ...start, campaign: { ...c, crossing: { ...newCrossing(0), at: 100, warned: 1 } } };

  it("has crew hurry to the escape vehicle, though its hatch shuts, and come back out of it after", () => {
    const safe = next(run(warned, { type: "shelter" }));
    expect(safe.modules.find((m) => m.id === VEHICLE)!.crew).toBe(2);
    expect(safe.closedHatches.length).toBeGreaterThan(0);
    const port = doorwaysOf(warned).get(VEHICLE)![0]!.at;
    const motion = following(warned);
    motion.follow(safe, false);
    const nearest = new Map<number, number>();
    let jump = 0;
    let last = new Map(motion.bodies(false).map((b) => [b.id, b]));
    let gone = 0;
    watch(motion, 12, 1, (bodies, at) => {
      for (const b of bodies) {
        nearest.set(b.id, Math.min(nearest.get(b.id) ?? Infinity, Math.hypot(b.x - port.x, b.y - port.y)));
        jump = Math.max(jump, Math.hypot(b.x - last.get(b.id)!.x, b.y - last.get(b.id)!.y));
      }
      if (bodies.length === 0 && gone === 0) gone = at;
      last = new Map(bodies.map((b) => [b.id, b]));
    });
    expect([...nearest.values()].every((d) => d < 6)).toBe(true);
    expect(jump).toBeLessThan(5);
    expect(gone).toBeGreaterThan(1);
    expect(gone).toBeLessThan(6);
    motion.follow({ ...warned, tick: safe.tick + 1, campaign: { ...warned.campaign!, crossing: { ...warned.campaign!.crossing!, sheltered: [] } } }, false);
    watch(motion, 25);
    expect(motion.whereabouts().inside).toEqual({ [HABITAT]: 2 });
  });
});
