// How the crew get about (#384 to #386): each person followed from one moment
// to the next, wherever the station says they belong (crewLook.ts). They float,
// work with their hands, push off and glide to somewhere else in their room,
// and travel through the doorways when the game moves them; or, for a
// spacewalk (#387), out of the airlock and hand over hand along the hull. It's all for show:
// it reads the station, never changes it, and uses no numbers of the
// simulation's. Pure: no Pixi.
import { isSpacecraft, type ModuleId, type PlacedModule, type Station } from "../sim";
import { badAir, bagsIn, between, clearOfFire, crewKey, crewScene, driftAt, fromPart, inBeds, isVisitor, roomIn, tendedRacks, type CrewFigure, type CrewScene, type Place } from "./crewLook";
import { holdNear, outsideOf, wayOutside, wayToAirlock, type Outside } from "./crewOutside";
import { workingKits } from "./equipmentState";
import { asleep, blend, climbing, ease, exercising, floating, gliding, HOLDS_ON, pushingOff, RESTS, talking, turned, working, workingOutside, type Pose } from "./crewPose";
import { along, doorwaysOf, floorNear, lengthOf, openWay, wayBetween, waysKey, type Way } from "./crewWays";
import { bounds, type Point } from "./geometry";
import { rackCentre } from "./interior";

/** Someone as they're drawn at this moment. */
export interface CrewBody extends Point {
  /** Whose body it is, for as long as they're on view. */
  id: number;
  wears: CrewFigure["wears"];
  look: CrewFigure["look"];
  outside: boolean;
  striped?: boolean;
  tether?: Point;
  heading: number;
  size: number;
  pose: Pose;
  alpha: number;
  /** How far into a sleeping bag they are, from 0 to 1. */
  tucked?: number;
}

/** How far someone coasts in a second at 1×, in grid px: a module in about four. */
const GLIDE_SPEED = 22;
/** And in a hurry: to a fire, or to shelter (#390). */
const HURRY_SPEED = 50;
/** And hand over hand along the hull: about three seconds a cell, as the simulation has it. */
const CLIMB_SPEED = 16;
/** How far apart a tether is clipped on along the hull. */
const CLIPS = 40;
/** How long after the first of a pair the second comes out of the airlock, in seconds. */
const AFTER_YOU = 2;
/** How far apart people come out of a spacecraft, in seconds at 1×, and how much quicker at faster speeds. */
const ONE_BY_ONE = 1.6;
const QUICKER = 8;
/** Seconds to gather themselves and push off, and to catch themselves and turn round. */
const BRACE = 0.5;
const ARRIVE = 0.8;
/** The longest any trip takes at faster speeds, in seconds. */
const HURRY = 1.8;
/** Or each half of it does, when it's by an airlock. */
const HURRY_HALF = 0.7;
/** How long someone takes to fade from one place to another, half of it going and half coming. */
const FADE = 0.4;
/** Seconds someone stays put before moving elsewhere in their room: from this many, to this many more. */
const STAY = { rest: [5, 9], rack: [9, 10], sleep: [25, 25], exercise: [14, 12] } as const;
/** How often someone off duty who might exercise or sleep next does. */
const EXERCISES = 0.4;
const SLEEPS = 0.45;
/** How near two people are to talk, how often someone goes over to someone, how long they take to turn to each other, and how often they look round for someone, in seconds. */
const TALKS = 30;
const GOES_OVER = 0.45;
const TURNS = 1.4;
const LOOKS_FOR = 0.5;
/** How long someone takes to roll over to glide. */
const ROLLS = 1.1;
/** How long someone takes to turn and settle another way where they are, and how far round they turn, at least and at most: in a room with nowhere else to float to (#391). */
const SHIFTS = 2.6;
const SHIFT_ROUND = [0.4, 1.1] as const;
/** How near a wall is to the top of someone's head to hold on to it. */
const IN_REACH = 5;
/** How far off somewhere else is, at least. */
const ELSEWHERE = 16;
/** How many places someone looks at before staying where they are. */
const LOOKS_ROUND = 40;
/** More ticks than this between two looks at the station, and nobody's journey was seen: everyone is just there. */
const UNSEEN_TICKS = 300;

interface Snapshot extends Point {
  heading: number;
  size: number;
  pose: Pose;
  alpha: number;
  tether?: Point;
  tucked?: number;
}

/** A journey, or the part of one before or after an airlock. */
interface Trip {
  from: Snapshot;
  way: Way;
  /** How much of it is done, from 0 to 1. */
  done: number;
  /** The way they face as they set off. */
  first: number;
  /** Within one room, at its own pace. */
  room: boolean;
  /** One half of a journey by an airlock. */
  half: boolean;
  /** Along the hull. */
  climb: boolean;
  /** In a hurry, at any speed. */
  hurry: boolean;
  /** How far round they roll as they set off along the hull, or settle, and as they arrive. */
  round?: number;
  over?: { round?: number };
  /** Turning and settling another way where they are, with no push-off (#391). */
  shift?: boolean;
  /** How far round their heading still has to come, kept so that it never changes sides: as they set off, and as they arrive. */
  leave?: { round?: number };
  reach?: { round?: number };
  /** How many times quicker than at 1× it's going: they turn and roll over more of it, so that it never looks like a jolt. */
  pace?: number;
  /** Their spacecraft has gone without them: the last of it, whatever the speed. */
  late?: boolean;
}

interface Person {
  id: number;
  figure: CrewFigure;
  /** Where they're staying, or on their way to: nobody else takes it. */
  place: Place;
  /** What sets their movements apart from everyone else's. */
  own: number;
  trip?: Trip;
  /** Where they're going once they're through the airlock: what they'll be then. */
  after?: CrewFigure;
  /** The airlock they went out by, to come back in by, and when they came out of it. */
  airlock?: ModuleId;
  outAt?: number;
  /** Fading out of one place, as they were there if they were seen, and into another. */
  fade?: { from: Snapshot | undefined; as?: CrewFigure; left: number };
  /** The way they rest where they are, off duty (#395). */
  rests: number;
  /** Turned to someone on this side to talk, this far, from 0 to 1. */
  talk?: { side: 1 | -1; to: number; on: boolean; turned: number; round?: number };
  /** Which side of them the part they're working on outside is. */
  beside?: 1 | -1;
  /** Seconds until they might move elsewhere in their room, and how many times they have. */
  stays: number;
  moves: number;
  /** The sleeping bag or Exercise kit they have, by its number in the room or its slot (#389). */
  using?: { kind: "sleep" | "exercise"; at: number };
  /** How many turns they've had at each. */
  had: { sleep: number; exercise: number };
  /** On their way out of sight: into a spacecraft, or a room with no space to show them. */
  leaving?: boolean;
}

/** One pose into another that's still rolling: the same way round all the time, the short way when it began. */
const rolled = (a: Pose, b: Pose, t: number, by: { round?: number }): Pose => {
  const short = turned(0, b.roll - a.roll, 1);
  by.round ??= short;
  return { ...blend(a, b, t), roll: a.roll + (short + Math.round((by.round - short) / (2 * Math.PI)) * 2 * Math.PI) * t };
};
/** One heading into another that's still changing: whichever way round it's going, it keeps to. */
const facing = (a: number, b: number, t: number, by: { round?: number }): number => {
  const short = turned(0, b - a, 1);
  by.round = short + Math.round(((by.round ?? short) - short) / (2 * Math.PI)) * 2 * Math.PI;
  return a + by.round * t;
};
/** A number from 0 to 1 that's always the same for these two. */
const chance = (a: number, b: number): number => {
  let n = Math.imul(a ^ 0x5bd1e995, 0x9e3779b1) ^ Math.imul(b + 17, 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
  n ^= n >>> 13;
  return (n >>> 0) / 4294967296;
};
const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
/** Which side of someone in a place this is on, as they're seen: 1, -1, or 0 if it's more ahead of them or behind. */
const sideOf = (place: Place, to: Point): 1 | -1 | 0 => {
  const across = (Math.cos(place.heading) * (to.y - place.y) - Math.sin(place.heading) * (to.x - place.x)) / (distance(place, to) || 1);
  return Math.abs(across) < 0.6 ? 0 : across > 0 ? 1 : -1;
};
const placeOf = ({ x, y, heading, size, drift }: Place): Place => ({ x, y, heading, size, drift });

export interface CrewMotion {
  /** Takes in the station as it is now: whoever belongs somewhere else sets off. `still` (reduced motion) has them fade there instead. */
  follow(station: Station, still: boolean): void;
  /** Whoever the next `follow` moves is just there: an undone change, or another game. */
  settle(): void;
  /** Lets this many seconds go by at this speed. */
  pass(seconds: number, speed: number, still: boolean): void;
  /** Everyone, as they are now, or without Visitors out of their spacecraft. */
  bodies(still: boolean, crewOnly?: boolean): CrewBody[];
  /** Whether anyone moves by themselves as time passes. */
  moving(still: boolean): boolean;
  /** Which crew are in each module, and how many are on their way: for tests. Visitors are counted apart, as they belong to their spacecraft. */
  whereabouts(): { inside: Record<ModuleId, number>; outside: number; travelling: number };
  visiting(): number;
  /** Who is having a turn at what. */
  turns(): { id: number; moduleId: ModuleId; kind: "sleep" | "exercise"; at: number }[];
  /** Who has turned to whom to talk, each pair once. */
  talking(): [number, number][];
}

export function createCrewMotion(): CrewMotion {
  let people: Person[] = [];
  let nextId = 1;
  let clock = 0;
  let known: { station: Station; key: string; ways: string } | undefined;
  let scene: CrewScene = { figures: [], crowded: [], hidden: [] };
  let settling = true;
  /** Seconds until those resting next look round for company. */
  let company = 0;
  let modules = new Map<ModuleId, PlacedModule>();
  let doorways: ReturnType<typeof doorwaysOf> = new Map();
  /** The ways as they were before crew sheltering shut the hatches behind them, and the spacecraft those are to. */
  let shelter: { doorways: typeof doorways; to: Set<ModuleId> } | undefined;
  const waysTo = (id: ModuleId): typeof doorways => (shelter?.to.has(id) ? shelter.doorways : doorways);
  /** The outside of the station, once somebody is on it. */
  let hull: Outside | undefined;
  const outside = (): Outside => (hull ??= outsideOf(modules));
  /** What each module asked of whoever was in it, so that those it asks nothing new of are left alone. */
  let asked = new Map<ModuleId, string>();

  /** Someone off duty: in a bag or a bed, on a kit, talking, or floating. */
  const resting = (p: Person, t: number): Pose => {
    const module = modules.get(p.figure.moduleId);
    if (p.using?.kind === "sleep" || (module && inBeds(module))) return asleep(t, p.own);
    if (p.using) return exercising(t, p.own, (module && sideOf(p.place, rackCentre(module, p.using.at))) || 1);
    const rest = floating(p.rests, t, p.own);
    return p.talk ? rolled(rest, talking(t, p.own, p.talk.side), ease(p.talk.turned), p.talk) : rest;
  };

  /** How someone will rest once they're where they're going: another way than before, holding on to the wall if there's one past their head. */
  const settleDown = (p: Person): void => {
    delete p.talk;
    const module = modules.get(p.figure.moduleId);
    const { x, y, heading, size } = p.place;
    const r = module && bounds(module);
    const top = { x: x + Math.cos(heading) * (size / 2 + IN_REACH), y: y + Math.sin(heading) * (size / 2 + IN_REACH) };
    const wall = r !== undefined && (top.x < r.left || top.y < r.top || top.x > r.left + r.width || top.y > r.top + r.height);
    p.rests = wall && chance(p.id, p.moves + 60) < 0.6 ? HOLDS_ON : Math.floor(chance(p.id, p.moves + 30) * (RESTS - 1));
  };

  /** Has those resting beside each other turn to talk, and turn away once one of them goes. */
  const lookForCompany = (): void => {
    const idle = people.filter((p) => p.figure.doing === "rest" && !p.figure.outside && !p.figure.hurry && !p.trip && !p.fade && !p.leaving && !p.after && !p.using);
    const beside = (p: Person): Person | undefined => {
      let best: Person | undefined;
      for (const q of idle) if (q !== p && q.figure.moduleId === p.figure.moduleId && distance(p.place, q.place) <= TALKS && sideOf(p.place, q.place) && sideOf(q.place, p.place) && (!best || distance(p.place, q.place) < distance(p.place, best.place))) best = q;
      return best;
    };
    const mates = new Map(idle.map((p) => [p, beside(p)]));
    for (const p of people) {
      const mate = mates.get(p);
      const on = mate !== undefined && mates.get(mate) === p;
      if (on && p.talk?.to === mate.id) p.talk.on = true;
      else if (on && !p.talk) p.talk = { side: sideOf(p.place, mate.place) || 1, to: mate.id, turned: 0, on };
      else if (p.talk) p.talk.on = false;
    }
  };

  /** Which side of a spacewalker the part is on: between them and the other of the pair. */
  const besidePart = (p: Person): 1 | -1 => {
    const other = people.find((q) => q !== p && bound(q).outside && bound(q).jobId === p.figure.jobId);
    // Still that side once the other has gone in.
    return (p.beside = (other && sideOf(p.place, bound(other))) || p.beside || 1);
  };

  /** Someone staying put at this moment. */
  const holding = (p: Person, still: boolean): Snapshot => {
    const t = still ? 0 : clock;
    const by = driftAt(p.place, t * 10, still);
    const busy = p.figure.doing !== "rest" && !p.leaving;
    const pose = busy ? (p.figure.outside ? workingOutside(t, p.own, besidePart(p)) : working(t, p.own)) : resting(p, t);
    return { x: p.place.x + by.x, y: p.place.y + by.y, heading: p.place.heading + by.turn, size: p.place.size, pose, alpha: 1, ...(p.using?.kind === "sleep" ? { tucked: 1 } : {}), ...(p.figure.outside && p.figure.tether ? { tether: p.figure.tether } : {}) };
  };

  /** Someone as they are at this moment. */
  const now = (p: Person, still: boolean): Snapshot => {
    const end = holding(p, still);
    if (p.fade) {
      const half = FADE / 2;
      // Longer to go than a fade takes: waiting for whoever is first.
      if (p.fade.left > half && p.fade.from) return { ...p.fade.from, alpha: p.fade.from.alpha * Math.min(1, (p.fade.left - half) / half) };
      if (p.trip) return p.trip.from;
      return { ...end, alpha: p.leaving ? 0 : 1 - Math.min(1, p.fade.left / half) };
    }
    const trip = p.trip;
    if (!trip) return end;
    const { from, way } = trip;
    if (trip.shift) {
      const k = ease(trip.done);
      return { ...end, x: from.x + (end.x - from.x) * k, y: from.y + (end.y - from.y) * k, heading: facing(from.heading, end.heading, k, (trip.reach ??= {})), size: from.size + (end.size - from.size) * k, pose: rolled(from.pose, end.pose, k, trip), alpha: from.alpha + (end.alpha - from.alpha) * k, ...(from.tucked ? { tucked: from.tucked * (1 - k) } : {}) };
    }
    const total = lengthOf(way);
    const lasts = tripLasts(trip);
    const at = trip.done * lasts;
    // Coasting starts as they push off, and ends as their hands reach the place.
    const gone = Math.max(0, Math.min(1, (at - BRACE * 0.7) / (lasts - BRACE * 0.7 - ARRIVE * 0.4)));
    const s = total * (gone < 0.9 ? gone * 1.05 : 1 - 0.055 * (1 - (gone - 0.9) / 0.1) ** 1.9);
    const [here, ahead, behind] = [along(way, s), along(way, s + 7), along(way, s - 5)];
    const path = distance(ahead, behind) > 0.5 ? Math.atan2(ahead.y - behind.y, ahead.x - behind.x) : trip.first;
    const pace = trip.pace ?? 1;
    const setOff = ease(at / Math.min(BRACE * pace, lasts * 0.3));
    const heading = setOff < 1 ? facing(from.heading, at < BRACE ? trip.first : path, setOff, (trip.leave ??= {})) : path;
    const size = from.size + (end.size - from.size) * trip.done;
    // Clipped on again every so often, a little behind them.
    const tether = trip.climb ? { tether: holdNear(outside(), along(way, Math.max(0, Math.floor((s - 8) / CLIPS) * CLIPS))) } : {};
    // Rolling over to face down as they go.
    const over = (pose: Pose): Pose => (trip.climb ? pose : { ...pose, roll: turned(from.pose.roll, Math.PI, ease(at / Math.min(ROLLS * pace, lasts * 0.4))) });
    if (at < BRACE) {
      const k = ease(at / BRACE);
      return { x: from.x + (here.x - from.x) * k, y: from.y + (here.y - from.y) * k, heading, size, pose: trip.climb ? rolled(from.pose, climbing(s), setOff, trip) : over(blend(from.pose, pushingOff, k)), alpha: from.alpha + (1 - from.alpha) * k, ...(from.tucked ? { tucked: from.tucked * (1 - k) } : {}), ...tether };
    }
    const away = ease((lasts - at) / ARRIVE);
    // Their body comes round over more of a quick trip than their hands take to stop them.
    const settled = 1 - ease((lasts - at) / Math.min(ARRIVE * pace, lasts * 0.35));
    const coasting = trip.climb ? rolled(from.pose, climbing(s), setOff, trip) : over(blend(pushingOff, gliding(clock, p.own), ease((at - BRACE) / 0.3)));
    return { x: end.x + (here.x - end.x) * away, y: end.y + (here.y - end.y) * away, heading: settled > 0 ? facing(end.heading, heading, 1 - settled, (trip.reach ??= {})) : heading, size, pose: settled > 0 ? rolled(coasting, end.pose, settled, (trip.over ??= {})) : coasting, alpha: p.leaving && !p.after ? away : 1, ...(end.tucked ? { tucked: 1 - away } : {}), ...tether };
  };

  /** How long a trip takes at 1×. */
  const tripLasts = ({ way, climb, hurry, shift }: Trip): number => shift ? SHIFTS : BRACE + ARRIVE + lengthOf(way) / (climb ? CLIMB_SPEED : hurry ? HURRY_SPEED : GLIDE_SPEED);

  /** The module someone is in at this moment: the one they're passing through, on a trip. */
  const moduleNow = (p: Person): ModuleId => {
    if (!p.trip) return p.figure.moduleId;
    const s = p.trip.done * lengthOf(p.trip.way);
    return p.trip.way.through.reduce((id, t) => (t.from <= s ? t.id : id), p.trip.way.through[0]!.id);
  };

  /** What they are, or will be once they're through the airlock. */
  const bound = (p: Person): CrewFigure => p.after ?? p.figure;

  const tripOf = (p: Person, from: Snapshot, way: Way, kind: Pick<Trip, "room" | "half" | "climb">): Trip => {
    const ahead = along(way, 7);
    return { from, way, done: 0, first: distance(ahead, from) > 0.5 ? Math.atan2(ahead.y - from.y, ahead.x - from.x) : p.place.heading, hurry: bound(p).hurry === true, ...kind };
  };

  /** Turning and settling where they are, or right beside it. */
  const shiftOf = (p: Person, from: Snapshot): Trip => ({ ...tripOf(p, from, openWay(p.figure.moduleId, [from, p.place]), { room: true, half: false, climb: false }), shift: true });

  /** Sends someone out by an airlock, or in: to it first, then the rest once they're there. False if there's no way. */
  const sendByAirlock = (p: Person, figure: CrewFigure, from: Snapshot, here: ModuleId): boolean => {
    const id = figure.outside ? figure.airlock : p.airlock;
    const airlock = id === undefined ? undefined : modules.get(id);
    if (!airlock || id === undefined) return false;
    const going = figure.outside;
    const over = wayToAirlock(outside(), going ? figure : from, id, going);
    if (!over) return false;
    const hatch = going ? over.line[0]! : over.line[over.line.length - 1]!;
    const step = floorNear(airlock, hatch);
    const heading = going ? Math.atan2(hatch.y - step.y, hatch.x - step.x) : Math.atan2(step.y - hatch.y, step.x - hatch.x);
    const { jobId: _, ...self } = p.figure;
    if (going) {
      const way = wayBetween(modules, doorways, { id: here, x: from.x, y: from.y }, { id, ...step });
      if (!way) return false;
      p.figure = { ...self, moduleId: id, doing: "rest" };
      p.place = { ...step, heading, size: Math.min(from.size, figure.size), drift: 0 };
      p.trip = tripOf(p, from, way, { room: false, half: true, climb: false });
    } else {
      // Nowhere to go from there: they'd only have to fade anyway.
      if (!wayBetween(modules, waysTo(figure.moduleId), { id, ...step }, { id: figure.moduleId, x: figure.x, y: figure.y })) return false;
      p.figure = { ...self, moduleId: id, doing: "rest", tether: hatch };
      p.place = { ...hatch, heading, size: from.size, drift: 0 };
      p.trip = tripOf(p, from, over, { room: false, half: true, climb: true });
    }
    p.after = figure;
    return true;
  };

  /** Through the airlock: out in a suit, or in without one, and on their way. */
  const passThrough = (p: Person, speed: number): void => {
    const figure = p.after!;
    const before = p.figure;
    const from = holding(p, false);
    const airlock = before.moduleId;
    delete p.after;
    p.figure = figure;
    p.place = placeOf(figure);
    p.stays = stay(p);
    const out = figure.outside;
    const module = modules.get(airlock);
    const over = out ? wayToAirlock(outside(), figure, airlock, true) : undefined;
    const start = out ? over?.line[0] : module && floorNear(module, from);
    const way = out ? over : start && wayBetween(modules, waysTo(figure.moduleId), { id: airlock, ...start }, { id: figure.moduleId, x: figure.x, y: figure.y });
    // Whoever gets to the airlock second lets the other one get clear.
    const first = Math.max(-Infinity, ...people.filter((q) => q !== p && q.airlock === airlock && q.outAt !== undefined).map((q) => q.outAt!));
    const wait = out && speed <= 1 ? Math.max(0, first + AFTER_YOU - clock) : 0;
    p.outAt = clock + wait;
    p.fade = { from, as: before, left: FADE + wait };
    if (out) p.airlock = airlock;
    else delete p.airlock;
    if (!start || !way) return;
    p.trip = tripOf(p, { ...start, heading: from.heading, size: out ? figure.size : Math.min(from.size, figure.size), pose: from.pose, alpha: 0 }, way, { room: false, half: true, climb: out });
  };

  /** How long before they might move elsewhere. */
  const stay = (p: Person): number => {
    const [least, more] = STAY[p.using?.kind ?? (p.figure.doing === "rack" ? "rack" : "rest")];
    return least + chance(p.id, p.moves) * more;
  };

  /** Sends someone to a place from where they are: by the doorways if there's a way, and by fading if not. */
  const send = (p: Person, figure: CrewFigure, still: boolean, start?: { id: ModuleId; at: Snapshot }): void => {
    const from = start?.at ?? now(p, still);
    // Fading from one place to another, they're still what they were until they've gone from the first.
    const was = (p.fade && p.fade.left > FADE / 2 && p.fade.as) || p.figure;
    const here = start?.id ?? (was === p.figure ? moduleNow(p) : was.moduleId);
    // Still waiting their turn to come out of a spacecraft: they come out of it all the same.
    if (!start && p.fade && !p.fade.from && p.trip && !still) {
      const { fade, trip } = p;
      send(p, figure, still, { id: trip.way.through[0]!.id, at: trip.from });
      if (p.trip) p.fade = fade;
      return;
    }
    const unseen = !start && p.fade !== undefined && p.fade.from === undefined;
    delete p.trip;
    delete p.fade;
    delete p.after;
    delete p.using;
    if (!still && !unseen && was.outside !== figure.outside && sendByAirlock(p, figure, from, here)) return;
    p.figure = figure;
    p.place = placeOf(figure);
    p.stays = stay(p);
    if (figure.outside && figure.airlock !== undefined) p.airlock = figure.airlock;
    const far = distance(from, p.place);
    // Turning to something where they are needs no push-off.
    if (far < 0.5 && here === figure.moduleId && was.outside === figure.outside && Math.abs(turned(0, p.place.heading - from.heading, 1)) < 0.4) {
      if (!still && !unseen) p.trip = shiftOf(p, from);
      return;
    }
    const climb = was.outside && figure.outside;
    const way = still || was.outside !== figure.outside || unseen ? undefined : climb ? wayOutside(outside(), from, p.place, figure.moduleId) : wayBetween(modules, waysTo(figure.moduleId), { id: here, x: from.x, y: from.y }, { id: figure.moduleId, x: p.place.x, y: p.place.y });
    settleDown(p);
    if (!way) {
      p.fade = unseen ? { from: undefined, left: FADE / 2 } : { from, as: was, left: FADE };
      return;
    }
    p.trip = tripOf(p, from, way, { room: !climb && way.through.length === 1, half: false, climb });
  };

  const appear = (figure: CrewFigure): Person => {
    const p: Person = { id: nextId++, figure, place: placeOf(figure), own: (nextId * 2.399 + (figure.who ?? 0) * 0.7) % 6.283, rests: 0, stays: 0, moves: 0, had: { sleep: 0, exercise: 0 } };
    settleDown(p);
    // So that they don't all move at once when a game opens.
    p.stays = stay(p) * chance(p.id, 991);
    return p;
  };

  /** Who takes which figure: themselves in the campaign; whoever is there already, or is nearest, where nobody has a record. */
  const cast = (figures: CrewFigure[]): Map<CrewFigure, Person | undefined> => {
    const parts = new Map<CrewFigure, Person | undefined>();
    const free = new Set(people.filter((p) => !p.leaving || p.figure.who !== undefined));
    const take = (f: CrewFigure, p: Person | undefined): void => {
      parts.set(f, p);
      if (p) free.delete(p);
    };
    const byRecord = new Map([...free].flatMap((p) => (p.figure.who === undefined ? [] : [[p.figure.who, p] as const])));
    const loose: CrewFigure[] = [];
    for (const f of figures) f.who === undefined ? loose.push(f) : take(f, byRecord.get(f.who));
    // Nobody with a record is ever mistaken for anybody else.
    const nearestTo = (f: CrewFigure, home: boolean): Person | undefined => {
      let best: Person | undefined;
      for (const p of free) {
        if (p.figure.who !== undefined || (p.figure.wears === "civilian") !== (f.wears === "civilian") || (home && p.figure.moduleId !== f.moduleId)) continue;
        if (!best || distance(p.place, f) < distance(best.place, f)) best = p;
      }
      return best;
    };
    for (const home of [true, false]) for (const f of loose) if (!parts.get(f)) take(f, nearestTo(f, home));
    return parts;
  };

  /** What a module asks of those in it, and who they are, with the Exercise kits they could use. */
  const asks = (figures: CrewFigure[], station: Station): Map<ModuleId, string> => {
    const by = new Map<ModuleId, unknown[]>();
    for (const f of figures) by.set(f.moduleId, [...(by.get(f.moduleId) ?? []), [f.who ?? null, f.doing, f.jobId ?? null, f.outside, f.wears, f.x, f.y, f.heading, f.size, f.hurry ?? false]]);
    return new Map([...by].map(([id, list]) => [id, JSON.stringify([list, workingKits(station, modules.get(id)!)])]));
  };

  /** Off-duty crew: those who might sleep or exercise. */
  const offDuty = (f: CrewFigure): boolean => f.doing === "rest" && !f.outside && f.wears !== "civilian";
  /** How many may sleep in a module at once: at most half of its off-duty crew. */
  const mostAsleep = (id: ModuleId): number => Math.floor(scene.figures.filter((f) => f.moduleId === id && offDuty(f)).length / 2);
  const using = (id: ModuleId, kind: "sleep" | "exercise"): Person[] => people.filter((q) => q.using?.kind === kind && q.figure.moduleId === id);

  /** Off-duty places in a room are anyone's: each goes to whoever is nearest, so nobody swaps for nothing. */
  const swapped = (parts: Map<CrewFigure, Person | undefined>): Map<Person, CrewFigure> => {
    const to = new Map<Person, CrewFigure>();
    const resting = new Map<string, { f: CrewFigure; p: Person }[]>();
    for (const [f, p] of parts) {
      if (!p) continue;
      to.set(p, f);
      const group = `${f.moduleId} ${isVisitor(f)}`;
      if (f.doing === "rest" && !f.outside) resting.set(group, [...(resting.get(group) ?? []), { f, p }]);
    }
    for (const list of resting.values()) {
      const spots = list.map(({ f }) => placeOf(f));
      // Those already in the room choose first.
      for (const { f, p } of [...list].sort((a, b) => Number(b.p.figure.moduleId === b.f.moduleId) - Number(a.p.figure.moduleId === a.f.moduleId))) {
        let best = 0;
        for (let i = 1; i < spots.length; i++) if (distance(spots[i]!, p.place) < distance(spots[best]!, p.place)) best = i;
        to.set(p, { ...f, ...spots.splice(best, 1)[0]! });
      }
    }
    return to;
  };

  /** Everyone just where they belong, as a game opens. */
  const place = (figures: CrewFigure[]): void => {
    const parts = cast(figures);
    people = figures.map((f) => {
      const p = parts.get(f) ?? appear(f);
      p.figure = f;
      p.place = placeOf(f);
      for (const k of ["trip", "fade", "leaving", "after", "airlock", "using", "talk"] as const) delete p[k];
      if (f.outside && f.airlock !== undefined) p.airlock = f.airlock;
      settleDown(p);
      return p;
    });
  };

  /** Whose spacecraft left before they got to it: they hurry to its port, and fade there. False if they can't get to it. */
  const missed = (p: Person, left: PlacedModule[], old: { modules: typeof modules; doorways: typeof doorways }): boolean => {
    if (p.figure.who === undefined || p.figure.outside || p.after || p.fade) return false;
    if (p.leaving && p.trip && left.some((m) => m.id === p.figure.moduleId)) {
      p.trip.late = true;
      return true;
    }
    const from = now(p, false);
    for (const craft of left) {
      const door = old.doorways.get(craft.id)?.[0];
      const way = door && wayBetween(old.modules, old.doorways, { id: moduleNow(p), x: from.x, y: from.y }, { id: craft.id, ...door.at });
      if (!way) continue;
      const { jobId: _, ...rest } = p.figure;
      p.leaving = true;
      p.figure = { ...rest, moduleId: craft.id, doing: "rest" };
      const last = along(way, lengthOf(way) - 6);
      p.place = { ...door.at, heading: Math.atan2(door.at.y - last.y, door.at.x - last.x), size: from.size, drift: 0 };
      p.trip = { ...tripOf(p, from, way, { room: false, half: false, climb: false }), late: true };
      return true;
    }
    return false;
  };

  const follow = (station: Station, still: boolean): void => {
    if (known?.station === station && !settling) return;
    const ways = known?.station.modules === station.modules && known.station.closedHatches === station.closedHatches ? known.ways : waysKey(station);
    const key = JSON.stringify([ways, crewKey(station), station.modules.map((m) => m.slots)]);
    const before = known;
    const old = { modules, doorways };
    known = { station, key, ways };
    modules = new Map(station.modules.map((m) => [m.id, m]));
    const seen = before !== undefined && !settling && station.tick >= before.station.tick && station.tick - before.station.tick <= UNSEEN_TICKS;
    if (seen && key === before.key) return;
    if (before?.ways !== ways) {
      doorways = doorwaysOf(station);
      const x = station.campaign?.crossing;
      shelter = x?.sheltered.length ? { doorways: doorwaysOf({ ...station, closedHatches: station.closedHatches.filter((k) => !x.shelterHatches.includes(k)) }), to: new Set(x.sheltered.map((g) => g.to)) } : undefined;
      hull = undefined;
    }
    const onJob = new Map<number, number[]>();
    if (seen) for (const f of people.map(bound)) if (f.jobId !== undefined && f.who !== undefined) onJob.set(f.jobId, [...(onJob.get(f.jobId) ?? []), f.who]);
    const was = scene;
    scene = crewScene(station, onJob);
    settling = false;
    const asking = asks(scene.figures, station);
    if (!seen) {
      place(scene.figures);
      asked = asking;
      return;
    }

    const parts = cast(scene.figures);
    const going = swapped(parts);
    const staying: Person[] = [];
    // Whoever is asleep or exercising stays so, if nobody has called them and there's still a turn for them.
    const kept = new Map<Person, CrewFigure>();
    const sleepers = new Map<ModuleId, number>();
    for (const [p, f] of going) {
      if (!p.using || p.leaving || f.hurry || f.moduleId !== p.figure.moduleId || !offDuty(f)) continue;
      if (p.using.kind === "exercise") {
        if (!workingKits(station, modules.get(f.moduleId)!).includes(p.using.at)) continue;
        if ([...going].some(([q, g]) => q !== p && g.moduleId === f.moduleId && !g.outside && between(p.place, g) < 0)) continue;
      } else {
        const n = (sleepers.get(f.moduleId) ?? 0) + 1;
        if (n > mostAsleep(f.moduleId)) continue;
        sleepers.set(f.moduleId, n);
      }
      kept.set(p, f);
    }
    // Spacecraft that have just left.
    const left = before.station.modules.filter((m) => isSpacecraft(m.type) && !modules.has(m.id));
    const hidden = new Map(scene.hidden.map((h) => [h.who, h]));
    const cameFrom = new Map(was.hidden.map((h) => [h.who, h]));
    for (const p of people) {
      const f = going.get(p);
      if (!f) {
        // Aboard a spacecraft, or one too many to show: they go there, and out of sight.
        const to = p.figure.who === undefined ? undefined : hidden.get(p.figure.who);
        if (!to && p.leaving && before.ways === ways) staying.push(p);
        else if (to && p.leaving && p.figure.moduleId === to.moduleId && before.ways === ways) staying.push(p);
        else if (to) {
          const { jobId: _, ...rest } = bound(p);
          const { hurry: __, ...calmly } = rest;
          send(p, { ...calmly, ...to.at, moduleId: to.moduleId, doing: "rest", outside: false, ...(to.hurry ? { hurry: true } : {}) }, still);
          // Only now: until they set off they were still working.
          p.leaving = true;
          staying.push(p);
        } else if (!still && left.length > 0 && missed(p, left, old)) staying.push(p);
        else {
          p.fade = { from: now(p, still), left: FADE };
          p.leaving = true;
          delete p.trip;
          delete p.after;
          staying.push(p);
        }
        continue;
      }
      staying.push(p);
      const unchanged = bound(p).moduleId === f.moduleId && asked.get(f.moduleId) === asking.get(f.moduleId) && !p.leaving;
      delete p.leaving;
      const keeps = kept.get(p);
      if (keeps) p.figure = keeps;
      if (unchanged || keeps) {
        // Nothing new is asked of them, but the way there may have changed.
        if ((p.trip || p.after) && before.ways !== ways) {
          const had = p.using;
          send(p, p.after ?? { ...p.figure, ...p.place }, still);
          if (had && !p.after) p.using = had;
        }
        continue;
      }
      send(p, f, still);
    }
    /** How long until the next person can come out of each spacecraft. */
    const queue = new Map<ModuleId, number>();
    for (const p of people) if (p.trip && p.fade && !p.fade.from) queue.set(p.trip.way.through[0]!.id, Math.max(queue.get(p.trip.way.through[0]!.id) ?? 0, p.fade.left + ONE_BY_ONE));
    for (const [f, p] of parts) {
      if (p) continue;
      const newcomer = appear(f);
      const from = f.who === undefined ? undefined : cameFrom.get(f.who);
      if (from && !f.outside && modules.has(from.moduleId)) {
        // Out of the spacecraft they were aboard, or the room they weren't shown in.
        send(newcomer, f, still, { id: from.moduleId, at: { ...from.at, pose: floating(newcomer.rests, clock, newcomer.own), alpha: 0 } });
        // One at a time through its port.
        if (newcomer.trip && isSpacecraft(modules.get(from.moduleId)!.type)) {
          const wait = queue.get(from.moduleId) ?? FADE / 2;
          newcomer.fade = { from: undefined, left: wait };
          queue.set(from.moduleId, wait + ONE_BY_ONE);
        }
      } else newcomer.fade = { from: undefined, left: FADE / 2 };
      staying.push(newcomer);
    }
    people = staying;
    asked = asking;
  };

  /** Has someone take a turn at an Exercise kit or in a sleeping bag, if one is free. */
  const takeTurn = (p: Person, module: PlacedModule, fits: (s: Place) => Place | undefined): boolean => {
    if (!known) return false;
    // Whoever has had fewer goes first.
    const mates = people.filter((q) => q !== p && !q.leaving && !q.after && q.figure.moduleId === module.id && offDuty(q.figure));
    const next = (kind: "sleep" | "exercise"): boolean => mates.every((q) => q.had[kind] >= p.had[kind]);
    const go = (kind: "sleep" | "exercise", at: number, to: Place): boolean => {
      const { size } = p.figure;
      send(p, { ...p.figure, ...to, drift: 0 }, false);
      // As long as ever once they're out of it.
      p.figure = { ...p.figure, size };
      p.using = { kind, at };
      p.had[kind]++;
      p.stays = stay(p);
      return true;
    };
    if (next("exercise") && chance(p.id, p.moves + 900) < EXERCISES) {
      const kit = workingKits(known.station, module).find((slot) => !using(module.id, "exercise").some((q) => q.using!.at === slot));
      if (kit !== undefined) {
        const part = rackCentre(module, kit);
        // Near the kit, and the way up the player sees it if there's little in it.
        const far = (s: Place): number => distance(s, part) + 5 * (1 + Math.sin(s.heading));
        let to: Place | undefined;
        for (const s of roomIn(module, p.figure.size)) if (sideOf(s, part) && (!to || far(s) < far(to)) && fits(s)) to = s;
        if (to) return go("exercise", kit, to);
      }
    }
    if (next("sleep") && chance(p.id, p.moves + 1700) < SLEEPS) {
      const sleeping = using(module.id, "sleep");
      const bags = bagsIn(module);
      const free = bags.map((_, i) => i).filter((i) => !sleeping.some((q) => q.using!.at === i));
      if (sleeping.length < mostAsleep(module.id) && free.length > 0) {
        const at = free.reduce((a, b) => (distance(bags[b]!, p.place) < distance(bags[a]!, p.place) ? b : a));
        return go("sleep", at, bags[at]!);
      }
    }
    return false;
  };

  /** Has someone turn a little and settle another way, about where they are: there's nowhere else to go in a small room, or a full one (#391). */
  const shift = (p: Person, spots: Place[], fits: (s: Place) => Place | undefined): void => {
    const from = now(p, false);
    let to: Place | undefined;
    for (let i = 0; i < LOOKS_ROUND && !to; i++) {
      const s = spots[Math.floor(chance(p.id * 131 + p.moves, i + 100) * spots.length)]!;
      const round = Math.abs(turned(0, s.heading - p.place.heading, 1));
      if (distance(s, p.place) < ELSEWHERE && round >= SHIFT_ROUND[0] && round <= SHIFT_ROUND[1]) to = fits(s);
    }
    // Nowhere to be but the bag: they sleep on.
    if (!to && p.using?.kind === "sleep") return;
    delete p.using;
    if (to) {
      p.figure = { ...p.figure, ...to };
      p.place = placeOf(to);
    }
    p.stays = stay(p);
    settleDown(p);
    p.trip = shiftOf(p, from);
  };

  /** Finds somewhere else for someone in their room, clear of everyone else's place. */
  const moveAbout = (p: Person): void => {
    p.moves++;
    p.stays = stay(p);
    const module = modules.get(p.figure.moduleId);
    if (!module || p.figure.outside || p.figure.doing === "job" || inBeds(module)) return;
    // By the door in smoke or bad air, they stay put (#390); and in a burning room there's no sleeping, and nobody goes near the flames.
    if (!known || badAir(known.station, module)) return;
    const safe = clearOfFire(known.station, module);
    const calm = p.figure.hurry !== true;
    const others = people.filter((q) => q !== p && !q.figure.outside && q.figure.moduleId === p.figure.moduleId).map((q) => q.place);
    /** The place with as much room as the others leave it: none if that's too little to float in. */
    const fits = (s: Place): Place | undefined => {
      if (!safe(s)) return undefined;
      let drift = s.drift;
      for (const o of others) {
        if (distance(s, o) > s.size + 8) continue;
        drift = Math.min(drift, between(s, o) - o.drift);
        if (drift < 0.6) return undefined;
      }
      return drift < 0.6 ? undefined : { ...s, drift };
    };
    // From a turn at something, back to floating first.
    if (calm && !p.using && offDuty(p.figure) && takeTurn(p, module, fits)) return;
    const spots = roomIn(module, p.figure.size);
    if (spots.length === 0) return;
    let to: Place | undefined;
    if (p.figure.doing === "rack") {
      // On to another rack that's running and nobody else is at.
      const racks = known ? tendedRacks(known.station, module) : [];
      const at = racks.reduce<Point | undefined>((a, b) => (a && fromPart(p.place, a) <= fromPart(p.place, b) ? a : b), undefined);
      const free = racks.filter((r) => r !== at && !people.some((q) => q !== p && q.figure.doing !== "rest" && q.figure.moduleId === module.id && fromPart(q.place, r) < 20));
      const rack = free[Math.floor(chance(p.id, p.moves + 500) * free.length)];
      if (!rack) return;
      let least = Infinity;
      for (const s of spots) {
        const far = fromPart(s, rack);
        if (far >= least) continue;
        const spot = fits(s);
        if (spot) [to, least] = [spot, far];
      }
    } else {
      // Over to someone for a talk, sometimes: beside them, the same way up.
      const mate = people.find((q) => q !== p && q.figure.moduleId === module.id && q.figure.doing === "rest" && !q.figure.outside && !q.leaving && !q.after && !q.using && !q.talk);
      if (mate && chance(p.id, p.moves + 2300) < GOES_OVER)
        for (const s of spots) {
          if (distance(s, mate.place) > TALKS || Math.cos(s.heading - mate.place.heading) < 0.8 || !sideOf(s, mate.place) || !sideOf(mate.place, s)) continue;
          if (!to || distance(s, p.place) < distance(to, p.place)) to = fits(s) ?? to;
        }
      for (let i = 0; i < LOOKS_ROUND && !to; i++) {
        const s = spots[Math.floor(chance(p.id * 131 + p.moves, i) * spots.length)]!;
        if (distance(s, p.place) >= ELSEWHERE) to = fits(s);
      }
      if (!to) return shift(p, spots, fits);
    }
    if (to) send(p, { ...p.figure, ...to }, false);
  };

  return {
    follow,
    settle: () => void (settling = true),
    pass(seconds, speed, still) {
      if (seconds <= 0) return;
      clock += seconds;
      if (!still && (company -= seconds) <= 0) {
        lookForCompany();
        company = LOOKS_FOR;
      }
      for (const p of people) {
        if (p.fade) {
          // Waiting their turn in a spacecraft is quicker at faster speeds.
          p.fade.left -= seconds * (speed > 1 && !p.fade.from && p.trip ? QUICKER : 1);
          if (p.fade.left <= (p.trip ? FADE / 2 : 0)) delete p.fade;
        } else if (p.trip) {
          // Reduced motion, asked for on the way: they're there.
          if (still) {
            delete p.trip;
            if (p.after) send(p, p.after, true);
          } else {
            // Moving about a room keeps its own pace; a journey hurries with the clock.
            const lasts = tripLasts(p.trip);
            const takes = (speed > 1 && !p.trip.room) || p.trip.late ? Math.min(lasts, p.trip.half ? HURRY_HALF : HURRY) : lasts;
            p.trip.done += seconds / takes;
            // Gradually, if the player changes the speed on the way.
            p.trip.pace = p.trip.pace === undefined ? lasts / takes : p.trip.pace + (lasts / takes - p.trip.pace) * Math.min(1, seconds * 4);
            if (p.trip.done >= 1) {
              delete p.trip;
              if (p.after) passThrough(p, speed);
            }
          }
        } else if (!still && !p.leaving) {
          if (p.talk && (p.talk.turned = Math.max(0, Math.min(1, p.talk.turned + (p.talk.on ? seconds : -seconds) / TURNS))) === 0 && !p.talk.on) delete p.talk;
          p.stays -= seconds;
          if (p.stays <= 0) moveAbout(p);
        }
      }
      // Out of sight: they've got to where they were going.
      if (people.some((p) => p.leaving && !p.trip && !p.fade)) people = people.filter((p) => !p.leaving || p.trip || p.fade);
    },
    bodies: (still, crewOnly = false) =>
      people.filter((p) => !crewOnly || !isVisitor(p.figure)).map((p) => {
        // Someone fading out of a spacewalk is still in their suit.
        const { wears, look, outside, striped } = (p.fade && p.fade.left > FADE / 2 && p.fade.as) || p.figure;
        return { id: p.id, wears, look, outside, ...(striped === undefined ? {} : { striped }), ...now(p, still) };
      }),
    moving: (still) => (still ? people.some((p) => p.fade || p.trip) : people.length > 0),
    turns: () => people.flatMap((p) => (p.using ? [{ id: p.id, moduleId: p.figure.moduleId, ...p.using }] : [])),
    talking: () => people.flatMap((p): [number, number][] => (p.talk?.on && p.talk.turned === 1 && p.id < p.talk.to && people.some((q) => q.id === p.talk!.to && q.talk?.on && q.talk.turned === 1) ? [[p.id, p.talk.to]] : [])),
    visiting: () => people.filter((p) => !p.leaving && isVisitor(p.figure)).length,
    whereabouts() {
      const inside: Record<ModuleId, number> = {};
      for (const p of people) if (!p.leaving && !p.figure.outside && !isVisitor(p.figure)) inside[moduleNow(p)] = (inside[moduleNow(p)] ?? 0) + 1;
      return { inside, outside: people.filter((p) => p.figure.outside).length, travelling: people.filter((p) => (p.trip && !p.trip.shift) || p.fade).length };
    },
  };
}

/** Everyone just where they belong and holding still, for a picture. */
export function settledCrew(station: Station): CrewBody[] {
  const motion = createCrewMotion();
  motion.follow(station, true);
  return motion.bodies(true, true);
}
