// How the crew get about (#384 to #386): people who stay themselves, work only at what's running, move about their room,
// and travel by open doorways when the game moves them. Always where the station says, once they've arrived.
import { describe, expect, it } from "vitest";
import { advance, applyCommand, connectionsOf, createCampaign, createStation, hatchKey, isSpacecraft, MODULE_TYPES, readyMadeStation, type Command, type PlacedModule, type Station } from "../sim";
import { between, bodyOf, bodyWide, crewScene, keptClear, type Place } from "./crewLook";
import { createCrewMotion, settledCrew, type CrewBody, type CrewMotion } from "./crewMotion";
import { doorwaysOf, lengthOf, wayBetween } from "./crewWays";
import { bounds, CELL, hullBounds, WALL, type Point } from "./geometry";

const run = (station: Station, ...commands: Command[]): Station =>
  commands.reduce((s, c) => {
    const r = applyCommand(s, c);
    if (!r.ok) throw new Error(`${r.reason}: ${r.message}`);
    return r.station;
  }, station);
const change = (s: Station, id: number, m: Partial<PlacedModule>): Station => ({ ...s, modules: s.modules.map((x) => (x.id === id ? { ...x, ...m } : x)) });
const idOf = (s: Station, type: PlacedModule["type"]) => s.modules.find((m) => m.type === type)!.id;
const following = (s: Station): CrewMotion => {
  const motion = createCrewMotion();
  motion.follow(s, false);
  return motion;
};
/** Lets time go by, looking at everyone every twentieth of a second. */
const watch = (motion: CrewMotion, seconds: number, speed = 1, look: (bodies: CrewBody[], at: number) => void = () => {}): void => {
  for (let i = 1; i <= Math.round(seconds * 20); i++) {
    motion.pass(0.05, speed, false);
    look(motion.bodies(false), i / 20);
  }
};
const headcounts = (s: Station) => Object.fromEntries(s.modules.filter((m) => m.crew > 0 && !isSpacecraft(m.type)).map((m) => [m.id, m.crew]));
/** Whether a point is on the floor of a room, or in the doorway between two. */
const doors = new Map<string, Point[]>();
const doorsOf = (s: Station): Point[] => {
  const key = JSON.stringify([s.modules.map((m) => m.id), s.closedHatches]);
  if (!doors.has(key)) doors.set(key, [...doorwaysOf(s).values()].flat().map((d) => d.at));
  return doors.get(key)!;
};
const inside = (s: Station, p: Point, slack = 0.6): boolean => {
  const wide = bodyWide(26) - slack;
  const onFloor = s.modules.some((m) => {
    const b = hullBounds(m);
    const by = WALL + wide;
    return MODULE_TYPES[m.type].pressurised && p.x >= b.left + by && p.x <= b.left + b.width - by && p.y >= b.top + by && p.y <= b.top + b.height - by;
  });
  return onFloor || doorsOf(s).some((at) => (Math.abs(p.x - at.x) < 2 && Math.abs(p.y - at.y) < 16) || (Math.abs(p.y - at.y) < 2 && Math.abs(p.x - at.x) < 16));
};

// The starting campaign: docking hub 1, truss 2, habitat 3 with both crew, life support 4, escape vehicle 5.
const [HUB, HABITAT] = [1, 3];
/** Everyone on the ready-made station, in rooms of every size. */
const busy = readyMadeStation();

describe("crew, moving (#384)", () => {
  it("start where they belong, and stay the same people whatever else changes", () => {
    const s = createCampaign(1);
    const motion = following(s);
    const before = motion.bodies(false);
    expect(before.map(({ x, y }) => ({ x: Math.round(x / 4), y: Math.round(y / 4) }))).toEqual(crewScene(s).figures.map(({ x, y }) => ({ x: Math.round(x / 4), y: Math.round(y / 4) })));
    // The station changes, and nothing is asked of them.
    motion.follow({ ...s, tick: s.tick + 1 }, false);
    motion.follow({ ...s, tick: s.tick + 2, closedHatches: [hatchKey(connectionsOf(s)[0]!)] }, false);
    expect(motion.bodies(false)).toEqual(before);
  });

  it("move their arms, legs and heads as they float, each in their own time", () => {
    const motion = following(createCampaign(1));
    const first = motion.bodies(false);
    motion.pass(1.5, 1, false);
    const later = motion.bodies(false);
    for (const [i, b] of later.entries()) {
      expect(b.pose.arms).not.toEqual(first[i]!.pose.arms);
      expect(b.pose.legs).not.toEqual(first[i]!.pose.legs);
      expect(b.pose.head).not.toBe(first[i]!.pose.head);
    }
    expect(later[0]!.pose.head).not.toBeCloseTo(later[1]!.pose.head, 3);
  });

  it("hold still while no time passes, and with reduced motion, and in a picture", () => {
    const motion = following(busy);
    motion.pass(3, 1, false);
    expect(motion.bodies(false)).toEqual(motion.bodies(false));
    expect(motion.moving(false)).toBe(true);
    const still = createCrewMotion();
    still.follow(busy, true);
    const first = still.bodies(true);
    for (let i = 0; i < 600; i++) still.pass(0.05, 1, true);
    expect(still.bodies(true)).toEqual(first);
    expect(still.moving(true)).toBe(false);
    expect(settledCrew(busy).map((b) => ({ ...b, id: 0 }))).toEqual(first.map((b) => ({ ...b, id: 0 })));
  });

  it("tend a lab's racks while they're running, two each, and not when they aren't", () => {
    let s = readyMadeStation();
    const lab = idOf(s, "lab");
    const inLab = (x: Station) => crewScene(x).figures.filter((f) => f.moduleId === lab).map((f) => f.doing).sort();
    s = advance(s, 1);
    // Two racks: one of its two crew looks after both.
    expect(inLab(s)).toEqual(["rack", "rest"]);
    const none = advance({ ...s, modules: s.modules.map((m) => (m.id === lab ? { ...m, slots: m.slots.map(() => null) } : m)) }, 1);
    expect(inLab(none)).toEqual(["rest", "rest"]);
  });

  it("keep their jobs when another ends", () => {
    const start = createCampaign(1);
    const c = start.campaign!;
    const job = (id: number, index: number) => ({ id, kind: "removal" as const, moduleId: HUB, mount: { kind: "slot" as const, index }, equipment: "battery" as const, duration: 60, progress: 0 });
    const both = { ...start, campaign: { ...c, jobs: [job(1, 0), job(2, 0)] as unknown as typeof c.jobs } };
    const on = (s: Station, id: number, was = new Map<number, number[]>()) => crewScene(s, was).figures.find((f) => f.jobId === id)?.who;
    const [first, second] = [on(both, 1)!, on(both, 2)!];
    expect(first).not.toBe(second);
    const one = { ...both, campaign: { ...both.campaign, jobs: [job(2, 0)] as unknown as typeof c.jobs } };
    expect(on(one, 2)).not.toBe(second);
    expect(on(one, 2, new Map([[2, [second]]]))).toBe(second);
  });
});

describe("crew, about their room (#385)", () => {
  it("glide to somewhere else in it, and never leave it, stop on a fitting or wall, or stop in each other's way", () => {
    const start = createCampaign(1);
    const s = change(change(busy, idOf(busy, "greenhouse"), { crew: 2 }), idOf(busy, "docking-node"), { crew: 2 });
    for (const station of [start, s]) {
      const motion = following(station);
      const trail = new Map<number, Set<string>>();
      let glides = 0;
      watch(motion, 60, 1, (bodies) => {
        const { inside: counts, travelling } = motion.whereabouts();
        expect(counts).toEqual(headcounts(station));
        glides += travelling;
        for (const b of bodies) {
          expect(inside(station, b), JSON.stringify([b.x, b.y])).toBe(true);
          trail.set(b.id, (trail.get(b.id) ?? new Set()).add(`${Math.round(b.x / 16)},${Math.round(b.y / 16)}`));
        }
        if (travelling > 0) return;
        for (const b of bodies) {
          const m = station.modules.find((x) => b.x > bounds(x).left && b.x < bounds(x).left + bounds(x).width && b.y > bounds(x).top && b.y < bounds(x).top + bounds(x).height)!;
          if (m.type === "centrifuge-ring") continue;
          for (const r of keptClear(m)) for (const p of bodyOf(b)) expect(Math.hypot(Math.max(r.x - p.x, 0, p.x - r.x - r.w), Math.max(r.y - p.y, 0, p.y - r.y - r.h)), `${m.type}`).toBeGreaterThanOrEqual(bodyWide(b.size) - 1e-6);
          for (const other of bodies) if (other !== b) expect(between(b as unknown as Place, other as unknown as Place)).toBeGreaterThanOrEqual(-1e-6);
        }
      });
      expect(glides).toBeGreaterThan(0);
      // Most of them get about in a minute.
      expect([...trail.values()].filter((t) => t.size > 3).length).toBeGreaterThan(trail.size / 2);
    }
  });

  it("push off, coast and arrive, no faster than they would and with no jumps", () => {
    const motion = following(busy);
    let last = motion.bodies(false);
    watch(motion, 90, 1, (bodies) => {
      for (const [i, b] of bodies.entries()) expect(Math.hypot(b.x - last[i]!.x, b.y - last[i]!.y)).toBeLessThan(3.2);
      last = bodies;
    });
  });

  it("rest in the beds of the Centrifuge ring, which has gravity", () => {
    const ring = idOf(busy, "centrifuge-ring");
    const s = change(busy, ring, { crew: 3 });
    const motion = following(s);
    const { top } = bounds(s.modules.find((m) => m.id === ring)!);
    const inRing = () => motion.bodies(false).filter((b) => b.y > top);
    const first = inRing().map(({ x, y, heading }) => ({ x, y, heading }));
    expect(first).toHaveLength(3);
    watch(motion, 40);
    expect(inRing().map(({ x, y, heading }) => ({ x, y, heading }))).toEqual(first);
  });
});

describe("crew, through the station (#386)", () => {
  /** One of the crew sent from one module to another: by headcount, as nobody can be stationed in a greenhouse, only work there. */
  const sent = (from: number, to: number, s: Station) => change(change(s, from, { crew: s.modules.find((m) => m.id === from)!.crew - 1 }), to, { crew: s.modules.find((m) => m.id === to)!.crew + 1 });

  it("travel by the doorways to where the player sends them, and never through a wall", () => {
    const [lab, greenhouse] = [idOf(busy, "lab"), idOf(busy, "greenhouse")];
    const motion = following(busy);
    const moved = sent(lab, greenhouse, busy);
    motion.follow(moved, false);
    expect(motion.whereabouts().travelling).toBe(1);
    // Still in the lab as they set off.
    expect(motion.whereabouts().inside[lab]).toBe(2);
    watch(motion, 25, 1, (bodies) => bodies.forEach((b) => expect(inside(moved, b), JSON.stringify([b.x, b.y])).toBe(true)));
    expect(motion.whereabouts().inside).toEqual(headcounts(moved));
  });

  it("find a way between any two rooms that share air, within walls and doorways", () => {
    const modules = new Map(busy.modules.map((m) => [m.id, m]));
    const ways = doorwaysOf(busy);
    const rooms = busy.modules.filter((m) => MODULE_TYPES[m.type].pressurised && !isSpacecraft(m.type));
    const middle = (m: PlacedModule) => ({ id: m.id, x: bounds(m).left + bounds(m).width / 2, y: bounds(m).top + bounds(m).height / 2 });
    for (const a of rooms)
      for (const b of rooms) {
        const way = wayBetween(modules, ways, middle(a), middle(b))!;
        expect(way, `${a.type} to ${b.type}`).toBeDefined();
        expect(way.through[0]!.id).toBe(a.id);
        expect(way.through[way.through.length - 1]!.id).toBe(b.id);
        expect(lengthOf(way)).toBeGreaterThanOrEqual(Math.hypot(middle(a).x - middle(b).x, middle(a).y - middle(b).y) - 1e-6);
        for (let i = 1; i < way.line.length; i++) {
          const [p, q] = [way.line[i - 1]!, way.line[i]!];
          for (let u = 0; u <= 1; u += 0.1) expect(inside(busy, { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u }), `${a.type} to ${b.type}`).toBe(true);
        }
      }
  });

  it("are there within two seconds at faster speeds, however far it is", () => {
    const [lab, ring] = [idOf(busy, "lab"), idOf(busy, "centrifuge-ring")];
    // Said by headcount, so that no rule about beds or spin gets in the way.
    const far = change(change(busy, lab, { crew: 1 }), ring, { crew: 1 });
    for (const speed of [3, 10]) {
      const motion = following(busy);
      motion.follow(far, false);
      watch(motion, 2, speed);
      expect(motion.whereabouts().inside).toEqual(headcounts(far));
    }
  });

  it("go to a job in another module, and back when it's done", () => {
    const s = createCampaign(1);
    const motion = following(s);
    const working = run(s, { type: "queue-removal", moduleId: HUB, mount: { kind: "slot", index: 0 } });
    const faces = () => motion.bodies(false).map((b) => [b.id, JSON.stringify(b.look)]).sort();
    const who = faces();
    motion.follow(working, false);
    watch(motion, 15);
    expect(motion.whereabouts().inside).toEqual({ [HUB]: 1, [HABITAT]: 1 });
    motion.follow({ ...s, tick: s.tick + 1 }, false);
    watch(motion, 15);
    expect(motion.whereabouts().inside).toEqual({ [HABITAT]: 2 });
    expect(faces()).toEqual(who);
  });

  it("never pass a closed hatch: they fade to the other side of it", () => {
    const [lab, greenhouse] = [idOf(busy, "lab"), idOf(busy, "greenhouse")];
    const moved = sent(lab, greenhouse, busy);
    const shut = connectionsOf(busy).filter((c) => [c.a.moduleId, c.b.moduleId].includes(greenhouse)).map(hatchKey);
    const motion = following(busy);
    motion.follow(moved, false);
    watch(motion, 2);
    // It closes while they're on their way.
    motion.follow({ ...moved, closedHatches: shut }, false);
    const { left } = bounds(busy.modules.find((m) => m.id === greenhouse)!);
    watch(motion, 1, 1, (bodies) => {
      for (const b of bodies) if (Math.abs(b.x - left) < CELL / 6) expect(b.alpha).toBeLessThan(0.01);
    });
    expect(motion.whereabouts().inside).toEqual(headcounts(moved));
  });

  it("fade between rooms with reduced motion, crossing none of what's between", () => {
    const [lab, greenhouse] = [idOf(busy, "lab"), idOf(busy, "greenhouse")];
    const moved = sent(lab, greenhouse, busy);
    const motion = createCrewMotion();
    motion.follow(busy, true);
    motion.follow(moved, true);
    expect(motion.moving(true)).toBe(true);
    const at = new Set<string>();
    for (let i = 0; i < 20; i++) {
      motion.pass(0.05, 1, true);
      for (const b of motion.bodies(true)) at.add(`${b.id}:${b.x},${b.y}`);
    }
    expect(motion.moving(true)).toBe(false);
    // Two places for whoever moved, and at most two for those who made room.
    expect(at.size).toBeLessThanOrEqual(motion.bodies(true).length * 2);
    expect(motion.whereabouts().inside).toEqual(headcounts(moved));
  });

  it("are just there after an undo, another game or a skip in time", () => {
    const [lab, greenhouse] = [idOf(busy, "lab"), idOf(busy, "greenhouse")];
    const moved = sent(lab, greenhouse, busy);
    const skipped = following(busy);
    skipped.follow({ ...moved, tick: busy.tick + 5000 }, false);
    expect(skipped.whereabouts()).toEqual({ inside: headcounts(moved), travelling: 0 });
    const undone = following(moved);
    undone.settle();
    undone.follow(busy, false);
    expect(undone.whereabouts()).toEqual({ inside: headcounts(busy), travelling: 0 });
  });

  it("go in and out of a spacecraft at its hatch", () => {
    const s = createCampaign(1);
    const ship = idOf(s, "crew-vehicle");
    const aboard = run(s, { type: "move-crew", from: HABITAT, to: ship });
    const motion = following(s);
    motion.follow(aboard, false);
    watch(motion, 20, 1, (bodies) => bodies.forEach((b) => b.alpha > 0.05 && expect(inside(aboard, b), JSON.stringify([b.x, b.y])).toBe(true)));
    expect(motion.bodies(false)).toHaveLength(1);
    motion.follow({ ...s, tick: s.tick + 1 }, false);
    expect(motion.bodies(false)).toHaveLength(2);
    watch(motion, 20);
    expect(motion.whereabouts().inside).toEqual({ [HABITAT]: 2 });
  });

  it("change nothing: the station is the same with somebody watching", () => {
    const s = createStation();
    const before = JSON.stringify(busy);
    const motion = following(busy);
    watch(motion, 5);
    expect(JSON.stringify(busy)).toBe(before);
    expect(createStation()).toEqual(s);
  });
});
