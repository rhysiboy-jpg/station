// How the crew get about (#384 to #386): people who stay themselves, work only at what's running, move about their room,
// and travel by open doorways when the game moves them. Always where the station says, once they've arrived.
import { describe, expect, it } from "vitest";
import { advance, applyCommand, connectionsOf, createCampaign, createStation, facingCell, footprintOf, hardpointsOf, hatchKey, isSpacecraft, MODULE_TYPES, readyMadeStation, stationReadings, type Command, type PlacedModule, type Station } from "../sim";
import { between, bodyOf, bodyWide, crewScene, keptClear, type Place } from "./crewLook";
import { createCrewMotion, settledCrew, type CrewBody, type CrewMotion } from "./crewMotion";
import { holdNear, outsideOf, wayToAirlock } from "./crewOutside";
import { along, doorwaysOf, lengthOf, wayBetween } from "./crewWays";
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
    expect(skipped.whereabouts()).toEqual({ inside: headcounts(moved), outside: 0, travelling: 0 });
    const undone = following(moved);
    undone.settle();
    undone.follow(busy, false);
    expect(undone.whereabouts()).toEqual({ inside: headcounts(busy), outside: 0, travelling: 0 });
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

describe("crew, on a spacewalk (#387)", () => {
  /** The starting campaign, with two crew out to fit an antenna on the habitat. */
  const start = createCampaign(1);
  const c = start.campaign!;
  const stocked: Station = { ...start, campaign: { ...c, cargo: { ...c.cargo, equipment: { ...c.cargo.equipment, antenna: 1 } } } };
  const fitting = run(stocked, { type: "queue-install", moduleId: HABITAT, mount: { kind: "hardpoint", index: 0 }, equipment: "antenna" });
  /** Whether a point is over a room or a spacecraft: well inside its hull. */
  const overARoom = (s: Station, p: Point): boolean =>
    s.modules.some((m) => {
      const b = hullBounds(m);
      return (MODULE_TYPES[m.type].pressurised || isSpacecraft(m.type)) && p.x > b.left + 1 && p.x < b.left + b.width - 1 && p.y > b.top + 1 && p.y < b.top + b.height - 1;
    });
  const suited = (motion: CrewMotion) => motion.bodies(false).filter((b) => b.outside);

  it("go to the airlock the simulation says, and come out of it in suits, one after the other", () => {
    const [job] = stationReadings(fitting).campaign!.jobs;
    expect(MODULE_TYPES[fitting.modules.find((m) => m.id === job!.airlock)!.type].airlock).toBe(true);
    const motion = following(stocked);
    motion.follow(fitting, false);
    // Nobody's outside until they've been to the airlock.
    expect(motion.whereabouts()).toEqual({ inside: { [HABITAT]: 2 }, outside: 0, travelling: 2 });
    const hull = hullBounds(fitting.modules.find((m) => m.id === job!.airlock)!);
    const first = new Map<number, { at: number; far: number }>();
    watch(motion, 60, 1, (bodies, at) => {
      for (const b of bodies) if (b.outside && b.alpha > 0 && !first.has(b.id)) first.set(b.id, { at, far: Math.hypot(Math.max(hull.left - b.x, 0, b.x - hull.left - hull.width), Math.max(hull.top - b.y, 0, b.y - hull.top - hull.height)) });
    });
    expect(first.size).toBe(2);
    for (const { far } of first.values()) expect(far).toBeLessThan(4);
    const [a, b] = [...first.values()].map((f) => f.at) as [number, number];
    expect(Math.abs(a - b)).toBeGreaterThan(1.9);
    expect(motion.whereabouts()).toEqual({ inside: {}, outside: 2, travelling: 0 });
    // Where the scene has them, at work.
    const places = crewScene(fitting).figures.filter((f) => f.outside);
    for (const p of places) expect(Math.min(...suited(motion).map((s) => Math.hypot(s.x - p.x, s.y - p.y)))).toBeLessThan(4);
  });

  it("go along the hull, tethered to it all the way, and never over a room", () => {
    const motion = following(stocked);
    motion.follow(fitting, false);
    let last = new Map<number, CrewBody>();
    let climbing = 0;
    const look = (bodies: CrewBody[]) => {
      const out = bodies.filter((x) => x.outside && x.alpha > 0.5);
      if (out.length === 2) expect(Math.hypot(out[0]!.x - out[1]!.x, out[0]!.y - out[1]!.y)).toBeGreaterThan(bodyWide(26) * 2);
      for (const b of bodies.filter((x) => x.outside && x.alpha > 0)) {
        expect(overARoom(fitting, b), JSON.stringify([b.x, b.y])).toBe(false);
        expect(b.tether).toBeDefined();
        expect(Math.hypot(b.tether!.x - b.x, b.tether!.y - b.y)).toBeLessThan(CELL * 1.6);
        const was = last.get(b.id);
        if (was?.outside) {
          const moved = Math.hypot(b.x - was.x, b.y - was.y);
          expect(moved).toBeLessThan(2.5);
          if (moved > 0.4) climbing++;
        }
      }
      last = new Map(bodies.map((b) => [b.id, b]));
    };
    watch(motion, 60, 1, look);
    expect(climbing).toBeGreaterThan(20);
    motion.follow({ ...stocked, tick: fitting.tick + 1 }, false);
    watch(motion, 60, 1, look);
  });

  it("go back in by the airlock when it's over, or called off halfway, and take off their suits", () => {
    for (const after of [60, 14, 6, 2]) {
      const motion = following(stocked);
      const who = motion.bodies(false).map((b) => b.id).sort();
      motion.follow(fitting, false);
      watch(motion, after);
      motion.follow({ ...stocked, tick: fitting.tick + 1 }, false);
      let jump = 0;
      let last = new Map(motion.bodies(false).map((b) => [b.id, b]));
      watch(motion, 70, 1, (bodies) => {
        for (const b of bodies) {
          const was = last.get(b.id);
          // Nobody is seen to jump: only through the airlock's wall, out of sight.
          if (was && was.outside === b.outside && was.alpha > 0.1 && b.alpha > 0.1) jump = Math.max(jump, Math.hypot(b.x - was.x, b.y - was.y));
        }
        last = new Map(bodies.map((b) => [b.id, b]));
      });
      expect(jump, `called off after ${after} s`).toBeLessThan(3.2);
      expect(motion.whereabouts()).toMatchObject({ inside: { [HABITAT]: 2 }, outside: 0 });
      expect(motion.bodies(false).map((b) => b.id).sort()).toEqual(who);
    }
  });

  it("work with both hands at the part, and don't look like that on the way", () => {
    const motion = following(stocked);
    motion.follow(fitting, false);
    const hands = { climbing: new Set<string>(), working: new Set<string>() };
    const ahead = (b: CrewBody) => b.pose.arms.map((a) => a[2][1]);
    watch(motion, 60, 1, (bodies, at) => {
      for (const b of bodies.filter((x) => x.outside && x.alpha === 1)) {
        const [l, r] = ahead(b) as [number, number];
        if (at > 50) hands.working.add(`${l < -45 && r < -45}`);
        else if (Math.abs(l - r) > 20) hands.climbing.add("one hand ahead");
      }
    });
    expect([...hands.working]).toEqual(["true"]);
    expect(hands.climbing.size).toBe(1);
  });

  it("are out and back within a few seconds at faster speeds, and just there after a skip or an undo", () => {
    const motion = following(stocked);
    motion.follow(fitting, false);
    watch(motion, 2.5, 10);
    expect(motion.whereabouts()).toMatchObject({ outside: 2, travelling: 0 });
    motion.follow({ ...stocked, tick: fitting.tick + 1 }, false);
    watch(motion, 2.5, 10);
    expect(motion.whereabouts()).toMatchObject({ outside: 0, travelling: 0 });
    expect(following(fitting).whereabouts()).toMatchObject({ outside: 2, travelling: 0 });
  });

  it("find a way from every airlock to every hardpoint of a big station, along the outside of its hulls", () => {
    const modules = new Map(busy.modules.map((m) => [m.id, m]));
    const o = outsideOf(modules);
    // But for those with a room on every side, whose crew can only come out on top.
    const roomAt = (x: number, y: number) => {
      const m = o.at.get(`${x},${y}`);
      return m !== undefined && (MODULE_TYPES[m.type].pressurised || isSpacecraft(m.type));
    };
    const airlocks = busy.modules.filter((m) => MODULE_TYPES[m.type].airlock && footprintOf(m).some(({ x, y }) => !roomAt(x - 1, y) || !roomAt(x + 1, y) || !roomAt(x, y - 1) || !roomAt(x, y + 1)));
    expect(airlocks.length).toBeGreaterThan(3);
    let over = 0;
    let points = 0;
    for (const m of busy.modules)
      for (const h of hardpointsOf(busy, m)) {
        const cell = facingCell(h);
        // Built over: nobody works there.
        if (o.at.has(`${cell.x},${cell.y}`)) continue;
        const at = { x: (cell.x + 0.5) * CELL, y: (cell.y + 0.5) * CELL };
        for (const a of airlocks) {
          const way = wayToAirlock(o, at, a.id, true)!;
          expect(way, `${a.id} to ${m.id}`).toBeDefined();
          for (let s = 6; s < lengthOf(way); s += 6) {
            const p = along(way, s);
            points++;
            if (overARoom(busy, p)) over++;
            const hold = holdNear(o, p);
            expect(Math.hypot(hold.x - p.x, hold.y - p.y)).toBeLessThan(CELL);
          }
        }
      }
    expect(points).toBeGreaterThan(1000);
    expect(over).toBe(0);
  });

  it("hook a new module up from beside its port, not from on top of a room", () => {
    const hub = start.modules.find((m) => m.id === HABITAT)!;
    const joined: Station = { ...start, modules: start.modules.map((m) => (m.id === hub.id ? { ...m, crew: 0, attachment: { stage: "hook-up" as const } } : m.id === HUB ? { ...m, crew: 2 } : m)), campaign: { ...c, members: c.members.map((p) => ({ ...p, moduleId: HUB })), jobs: [{ id: 900, kind: "hook-up", moduleId: hub.id, progress: 0, duration: 400 }], nextJobId: 901 } };
    const pair = crewScene(joined).figures.filter((f) => f.outside);
    expect(pair).toHaveLength(2);
    for (const f of pair) expect(overARoom(joined, f)).toBe(false);
    expect(Math.hypot(pair[0]!.x - pair[1]!.x, pair[0]!.y - pair[1]!.y)).toBeGreaterThan(20);
  });
});
