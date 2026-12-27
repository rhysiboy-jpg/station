// Off-duty crew take turns in the sleeping bags and at the Exercise kit (#389), for show only.
import { describe, expect, it } from "vitest";
import { createCampaign, readyMadeStation, type EquipmentTypeId, type PlacedModule, type Station } from "../sim";
import { bagsIn } from "./crewLook";
import type { CrewMotion } from "./crewMotion";
import { change, following, headcounts, run, watch } from "./crewMotion.testkit";
import { workingKits } from "./equipmentState";
import { rackCentre } from "./interior";

const HABITAT = 3;
const start = createCampaign(1);
const members = (s: Station, crew: number): Station => ({
  ...change(s, HABITAT, { crew }),
  campaign: { ...s.campaign!, members: Array.from({ length: crew }, (_, i) => ({ id: i + 1, arrived: 0, moduleId: HABITAT })) },
});
/** The habitat, with this many crew and nothing for them to do. */
const crowd = (crew: number): Station => members(start, crew);
const module = (s: Station): PlacedModule => s.modules.find((m) => m.id === HABITAT)!;
const withKit = (s: Station): Station => change(s, HABITAT, { slots: module(s).slots.map((x, i): EquipmentTypeId | null => (i === 0 ? "exercise-kit" : x)) });
const asleep = (m: CrewMotion) => m.turns().filter((t) => t.kind === "sleep");
const training = (m: CrewMotion) => m.turns().filter((t) => t.kind === "exercise");
/** Everyone's turns over this many minutes. */
function turnsIn(s: Station, minutes: number, each: (motion: CrewMotion) => void = () => {}) {
  const motion = following(s);
  const slept = new Set<number>();
  const trained = new Set<number>();
  watch(motion, minutes * 60, 1, () => {
    for (const t of asleep(motion)) slept.add(t.id);
    for (const t of training(motion)) trained.add(t.id);
    each(motion);
  });
  return { slept, trained, motion };
}

describe("sleeping bags", () => {
  it("are shared: at most half of those off duty at once, one to a bag, and everyone has a turn", () => {
    for (const crew of [2, 4]) {
      const { slept } = turnsIn(crowd(crew), 10, (m) => {
        expect(asleep(m).length).toBeLessThanOrEqual(crew / 2);
        expect(new Set(asleep(m).map((t) => t.at)).size).toBe(asleep(m).length);
        expect(m.whereabouts().inside).toEqual({ [HABITAT]: crew });
      });
      expect(slept.size).toBe(crew);
    }
  });

  it("aren't for someone on their own, who'd be more than half", () => {
    expect(turnsIn(crowd(1), 5).slept.size).toBe(0);
  });

  it("have whoever is asleep in one tucked in, on the bag, and nobody else", () => {
    let seen = 0;
    turnsIn(crowd(2), 4, (m) => {
      const bags = bagsIn(module(start));
      const tucked = m.bodies(false).filter((b) => b.tucked === 1);
      for (const b of tucked) expect(Math.min(...bags.map((bag) => Math.hypot(b.x - bag.x, b.y - bag.y)))).toBeLessThan(0.1);
      expect(tucked.length).toBeLessThanOrEqual(1);
      seen += tucked.length;
    });
    expect(seen).toBeGreaterThan(100);
  });
});

describe("the Exercise kit", () => {
  const s = withKit(crowd(3));

  it("is running, in these tests", () => expect(workingKits(s, module(s))).toEqual([0]));

  it("has one person at a time, beside it, and they take turns", () => {
    const kit = rackCentre(module(s), 0);
    const { trained } = turnsIn(s, 10, (m) => {
      expect(training(m).length).toBeLessThanOrEqual(1);
      const [t] = training(m);
      const b = t && m.bodies(false).find((x) => x.id === t.id);
      if (b && m.whereabouts().travelling === 0) expect(Math.hypot(b.x - kit.x, b.y - kit.y)).toBeLessThan(34);
    });
    expect(trained.size).toBe(3);
  });

  it("is left alone while it isn't running, and left when it stops", () => {
    const off: Station = { ...s, offline: [HABITAT] };
    expect(workingKits(off, module(off))).toEqual([]);
    expect(turnsIn(off, 4).trained.size).toBe(0);
    const motion = following(s);
    for (let i = 0; i < 400 && training(motion).length === 0; i++) watch(motion, 1);
    expect(training(motion)).toHaveLength(1);
    motion.follow({ ...off, tick: s.tick + 1 }, false);
    expect(training(motion)).toHaveLength(0);
  });
});

it("a Job calls them from the bag or the kit, and the rest sleep or exercise on", () => {
  for (const kind of ["sleep", "exercise"] as const) {
    const base = withKit(crowd(2));
    const s: Station = { ...base, campaign: { ...base.campaign!, cargo: { ...base.campaign!.cargo, equipment: { "data-storage": 2, antenna: 1 } } } };
    const motion = following(s);
    for (let i = 0; i < 900 && !motion.turns().some((t) => t.kind === kind); i++) watch(motion, 1);
    expect(motion.turns().some((t) => t.kind === kind)).toBe(true);
    // A spacewalk takes both of them.
    const busy = run(s, { type: "queue-install", moduleId: HABITAT, mount: { kind: "hardpoint", index: 0 }, equipment: "antenna" });
    motion.follow({ ...busy, tick: s.tick + 1 }, false);
    expect(motion.turns()).toHaveLength(0);
    watch(motion, 60);
    expect(motion.whereabouts().outside).toBe(2);
  }
});

it("someone new in the room wakes nobody", () => {
  const motion = following(crowd(2));
  for (let i = 0; i < 900 && asleep(motion).length === 0; i++) watch(motion, 1);
  watch(motion, 8);
  const [sleeper] = asleep(motion);
  if (!sleeper) throw new Error("nobody asleep");
  motion.follow({ ...crowd(3), tick: 1 }, false);
  expect(asleep(motion)).toEqual([sleeper]);
});

it("nobody sleeps or exercises on a paused game's behalf, or with motion reduced, and headcounts always hold", () => {
  const s = readyMadeStation();
  const motion = following(s);
  for (let i = 0; i < 600; i++) motion.pass(1, 1, true);
  expect(motion.turns()).toEqual([]);
  const { motion: later } = turnsIn(s, 3);
  expect(later.whereabouts().inside).toEqual(headcounts(s));
});
