// Where each person aboard belongs in the Illustrated look (#270, #336): one
// figure each, floating in their module at any angle, by the part while they
// work a job or tend a rack, or tethered out along the hull on a spacewalk.
// How they get there is crewMotion.ts. Pure: read from the station's crew and
// its job queue, with no Pixi.
import { airLevel, connectionsOf, crewMembers, fireIn, hardpointsOf, isOffline, isSpacecraft, leavingSoon, MODULE_TYPES, portsOf, RACKS_PER_CREW, rolesRun, scientistsIn, smokeLevel, stationReadings, type CrewRole, type JobReport, type ModuleId, type ModuleTypeId, type PlacedModule, type Station } from "../sim";
import { bounds, CELL, edgeFrame, MODULE_INSET, WALL, type Point, type Rect } from "./geometry";
import { holdsBeside, outsideOf } from "./crewOutside";
import { doorwaysOf } from "./crewWays";
import { workingKits, workingRacks } from "./equipmentState";
import { airlockMarkSpot, badgeSpot, fittingsOf, hullSize, rackCentre, toGrid } from "./interior";

/** How a person looks, whatever they wear: which of the skin and hair colours, and of the hair styles, and how they float. */
export interface PersonLook {
  skin: number;
  hair: number;
  style: number;
  pose: number;
  flip: boolean;
}

/** Room for one figure: its middle, the way its head points (0 is right, a quarter turn is down), and how long it is. */
export interface Place extends Point {
  heading: number;
  size: number;
  /** How far they can drift without touching anything, in grid px (#337). */
  drift: number;
}

export interface CrewFigure extends Place {
  /** Their crew record's id, in the campaign: whoever they are, wherever they go. Below zero for a Visitor out of their spacecraft (#388). */
  who?: number;
  /** Whether their hands are busy, on a job or tending a rack that's running, or they're off duty (#384). */
  doing: "job" | "rack" | "rest";
  /** The module they're in, or are working on from outside. */
  moduleId: ModuleId;
  /** Their role's patch (general before roles run), or civilian clothes for visitors and tourists. */
  wears: "general" | "scientist" | "engineer" | "civilian";
  look: PersonLook;
  /** The job they're working. */
  jobId?: number;
  /** Out on a spacewalk. */
  outside: boolean;
  /** Which of a spacewalking pair: one wears red stripes (#337). */
  striped?: boolean;
  /** Where their tether is fixed. */
  tether?: Point;
  /** The airlock their spacewalk goes out from (#387). */
  airlock?: ModuleId;
  /** They hurry there: to a fire, or to the door of a room in trouble (#390). */
  hurry?: true;
}

export interface CrewScene {
  figures: CrewFigure[];
  /** Modules with more people than fit, and spacecraft, which are closed hulls (#271): how many are in each, as a number. */
  crowded: { moduleId: ModuleId; people: number }[];
  /** Crew with records who aren't drawn, being aboard a spacecraft or one too many, and where they'd go out of sight. */
  hidden: { who: number; moduleId: ModuleId; at: Place; hurry?: true }[];
}

/** How many skin and hair colours and hair styles there are, and ways to float. */
export const LOOKS = { skin: 5, hair: 5, style: 3, pose: 2 } as const;

/** A person's look, from two numbers that are always theirs (#336): never the simulation's random numbers, which it would use up. */
export function personLook(a: number, b: number): PersonLook {
  let n = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35);
  const next = (of: number): number => {
    n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) + 0x6d2b79f5;
    n ^= n >>> 13;
    return (n >>> 0) % of;
  };
  next(2);
  return { skin: next(LOOKS.skin), hair: next(LOOKS.hair), style: next(LOOKS.style), pose: next(LOOKS.pose), flip: next(2) === 1 };
}

/** How long a figure is, head to toe: smaller only where a room is too full for the size before. */
const SIZES = [26, 22, 20, 18, 17] as const;
/** A body as three circles along it, as shares of its length: how far apart they are, and how big. */
const BODY_STEP = 0.32;
const BODY_WIDE = 0.18;
/** How far apart people off duty like to be, when there's room. */
const ELBOW_ROOM = 36;
/** How far anyone drifts, at most (#337). */
export const DRIFT = 3;

/** The middles of a body's three circles: head, waist and feet. */
export const bodyOf = ({ x, y, heading, size }: Pick<Place, "x" | "y" | "heading" | "size">): Point[] =>
  [1, 0, -1].map((k) => ({ x: x + Math.cos(heading) * size * BODY_STEP * k, y: y + Math.sin(heading) * size * BODY_STEP * k }));
/** How far a body reaches from its circles' middles. */
export const bodyWide = (size: number): number => size * BODY_WIDE;

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const gapTo = (p: Point, r: Rect) => Math.hypot(Math.max(r.x - p.x, 0, p.x - r.x - r.w), Math.max(r.y - p.y, 0, p.y - r.y - r.h));

/** A rectangle in a module's own frame, in grid space. */
function rectToGrid(module: PlacedModule, r: Rect): Rect {
  const [a, b] = [toGrid(module, r), toGrid(module, { x: r.x + r.w, y: r.y + r.h })];
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

/** What nobody may be drawn over in a module (#326), in grid space: its slots and fittings, its airlock's mark and its badge. */
export function keptClear(module: PlacedModule): Rect[] {
  const mark = airlockMarkSpot(module.type);
  return [
    ...fittingsOf(module.type, module.formerPorts).map((f) => rectToGrid(module, f)),
    ...(MODULE_TYPES[module.type].airlock ? [rectToGrid(module, { x: mark.x - 5, y: mark.y - 5, w: 10, h: 10 })] : []),
    badgeSpot(module),
  ];
}

const places = new Map<string, Place[]>();

/** How far apart the places tried are: finer in a small room, where every pixel counts. */
const stepIn = (type: ModuleTypeId): number => (Math.min(MODULE_TYPES[type].width, MODULE_TYPES[type].height) > 1 ? 3 : 1.5);

/** Every place in a module where a figure this long has room, for a module at cell (0, 0). Worked out once a kind, turn and size. */
function placesIn({ type, rotation, formerPorts }: PlacedModule, size: number): Place[] {
  const key = `${type}:${rotation}:${size}${formerPorts ? ":former" : ""}`;
  const known = places.get(key);
  if (known) return known;
  const list: Place[] = [];
  places.set(key, list);
  const module = { id: 0, type, rotation, ...(formerPorts && { formerPorts }), position: { x: 0, y: 0 } } as PlacedModule;
  const { w, h } = hullSize(type);
  const inner = rectToGrid(module, { x: WALL, y: WALL, w: w - WALL * 2, h: h - WALL * 2 });
  const clear = keptClear(module);
  const wide = bodyWide(size);
  const step = stepIn(type);
  for (let y = inner.y + wide; y <= inner.y + inner.h - wide; y += step) {
    for (let x = inner.x + wide; x <= inner.x + inner.w - wide; x += step) {
      for (let turn = 0; turn < 12; turn++) {
        const at = { x, y, heading: (turn * Math.PI) / 6, size };
        let room = Infinity;
        for (const p of bodyOf(at)) {
          room = Math.min(room, p.x - inner.x - wide, p.y - inner.y - wide, inner.x + inner.w - p.x - wide, inner.y + inner.h - p.y - wide);
          for (const r of clear) if (room >= 0) room = Math.min(room, gapTo(p, r) - wide);
          if (room < 0) break;
        }
        if (room >= 0) list.push({ ...at, drift: Math.min(DRIFT, room) });
      }
    }
  }
  return list;
}

/** The ring's beds, which its crew rest in: there's gravity there, and nowhere to float. */
const bedsIn = (module: PlacedModule): Place[] => lyingIn(module, "bed", 22);
/** Whether a module's crew rest in beds and don't float about. */
export const inBeds = (module: PlacedModule): boolean => bedsIn(module).length > 0;
/** The sleeping bags on a module's walls (#389). */
export const bagsIn = (module: PlacedModule): Place[] => lyingIn(module, "sleeping-bag", 19);

function lyingIn(module: PlacedModule, kind: "bed" | "sleeping-bag", size: number): Place[] {
  return fittingsOf(module.type, module.formerPorts)
    .filter((f) => f.kind === kind)
    .map((f) => {
      const r = rectToGrid(module, f);
      const across = r.w > r.h;
      // The pillow is at the left of a bed that lies across the screen, and at the top of one that lies down it.
      return { x: r.x + r.w / 2, y: r.y + r.h / 2, heading: across ? Math.PI : -Math.PI / 2, size, drift: 0 };
    });
}

/** Every place in a module where someone this long has room, in grid space. */
export function roomIn(module: PlacedModule, size: number): Place[] {
  const [ox, oy] = [module.position.x * CELL, module.position.y * CELL];
  return placesIn(module, size).map((p) => ({ ...p, x: p.x + ox, y: p.y + oy }));
}

/** How much room is between two people. Called for every place left each time someone takes one, so it makes nothing. */
export function between(a: Place, b: Place): number {
  let least = Infinity;
  const [ax, ay, bx, by] = [Math.cos(a.heading) * a.size * BODY_STEP, Math.sin(a.heading) * a.size * BODY_STEP, Math.cos(b.heading) * b.size * BODY_STEP, Math.sin(b.heading) * b.size * BODY_STEP];
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const [dx, dy] = [a.x + ax * i - b.x - bx * j, a.y + ay * i - b.y - by * j];
      least = Math.min(least, dx * dx + dy * dy);
    }
  return Math.sqrt(least) - bodyWide(a.size) - bodyWide(b.size);
}
/** Far enough apart that they can't touch, without measuring. */
const apart = (a: Place, b: Place): boolean => distance(a, b) > a.size;

/** How poor a place is for working at a part: how far their head is from it, and how much they'd have their back to it. */
export function fromPart(place: Place, part: Point): number {
  const head = bodyOf(place)[0]!;
  const facing = Math.cos(Math.atan2(part.y - place.y, part.x - place.x) - place.heading);
  return distance(head, part) + (1 - facing) * 14;
}

/**
 * Places for this many people in a module, or for as many as fit: those working
 * a part first and as near it as they can be, then the rest with room round
 * them. All the same size, the biggest there's room for.
 */
export function crewPlaces(module: PlacedModule, people: { part?: Point | undefined; lean?: number; brave?: boolean }[], { flames, doors }: { flames?: Rect | undefined; doors?: Point[] | undefined } = {}): Place[] {
  if (!MODULE_TYPES[module.type].pressurised || isSpacecraft(module.type) || people.length === 0) return [];
  const { left, top, width, height } = bounds(module);
  const middle = { x: left + width / 2, y: top + height / 2 };
  let most: Place[] = [];
  for (const size of SIZES) {
    const free = roomIn(module, size);
    // Only whoever is fighting a fire goes near it, and even they keep out of the flames if they can.
    const safe = flames ? new Set(free.filter((s) => fromFlames(s, flames) >= SINGED)) : undefined;
    const settle = (choose: (spots: Place[], person: { part?: Point | undefined; lean?: number }, taken: Place[]) => Place | undefined): Place[] => {
      const taken: Place[] = [];
      const beds = bedsIn(module).filter((b) => !flames || fromFlames(b, flames) >= SINGED);
      let spots = free;
      for (const person of people) {
        const at = (!person.part && beds.shift()) || choose(safe && !person.brave ? spots.filter((s) => safe.has(s)) : spots, person, taken);
        if (!at) break;
        taken.push(at);
        spots = spots.filter((s) => apart(s, at) || between(s, at) >= 0);
      }
      return taken;
    };
    const nicely = settle((spots, { part, lean = 0 }, taken) => {
      let best: Place | undefined;
      let least = Infinity;
      for (const s of spots) {
        let near = ELBOW_ROOM;
        if (!part) for (const t of taken) near = Math.min(near, distance(s, t));
        const cost = part
          ? fromPart(s, part) + (flames && fromFlames(s, flames) < 0 ? 60 : 0)
          : doors?.length
            ? Math.min(...doors.map((d) => distance(s, d)))
            : (ELBOW_ROOM - near) * 100 + distance(s, middle) + (1 - Math.cos(s.heading - lean)) * 8 - s.drift * 4;
        if (cost < least) [best, least] = [s, cost];
      }
      return best;
    });
    // Too tight for that: packed in from one corner, across or down.
    const packed = (along: (p: Place) => number) => settle((spots) => spots.reduce<Place | undefined>((a, b) => (a && along(a) <= along(b) ? a : b), undefined));
    const tries = nicely.length === people.length ? [nicely] : [nicely, packed((p) => p.y * 100 + p.x), packed((p) => p.x * 100 + p.y)];
    most = [most, ...tries].reduce((a, b) => (b.length > a.length ? b : a));
    if (most.length === people.length) break;
  }
  // Nobody drifts into anybody else.
  // Holding still by the door, nor out of their place at all.
  return most.map((p) => ({ ...p, drift: doors ? 0 : Math.max(0, Math.min(p.drift, ...most.filter((q) => q !== p).map((q) => between(p, q) / 2))) }));
}

/** How close to flames is too close, from the edge of a body. */
const SINGED = 7;
/** Where a fire's flames stand in a module: the corner they're drawn in. */
export function flamesIn(station: Station, module: PlacedModule): Rect | undefined {
  const fire = fireIn(station, module.id);
  if (!fire) return undefined;
  const { left, top, height } = bounds(module);
  const small = Math.min(MODULE_TYPES[module.type].width, MODULE_TYPES[module.type].height) === 1 ? 0.7 : 1;
  const edge = MODULE_INSET + 6;
  const [w, h] = fire.size === "large" ? [edge + 33 * small, edge + 29 * small] : [edge + 11 * small, edge + 20 * small];
  return { x: left, y: top + height - h, w, h };
}
/** How far someone in a place is from flames: below nothing if they're in them. */
const fromFlames = (place: Place, flames: Rect): number => Math.min(...bodyOf(place).map((p) => gapTo(p, flames))) - bodyWide(place.size);
/** Whether a place is far enough from a fire in its module. */
export const clearOfFire = (station: Station, module: PlacedModule): ((place: Place) => boolean) => {
  const flames = flamesIn(station, module);
  return (place) => !flames || fromFlames(place, flames) >= SINGED;
};

/** Places for as many of this many Visitors as there's room for, clear of those already in a module. */
function visitorPlaces(module: PlacedModule, taken: readonly Place[], visitors: number): Place[] {
  let most: Place[] = [];
  for (const size of SIZES) {
    const all = [...taken];
    let spots = roomIn(module, size);
    const mine: Place[] = [];
    while (mine.length < visitors) {
      let best: Place | undefined;
      let most = -Infinity;
      for (const s of spots) {
        let room = s.drift;
        for (const t of all) if (!apart(s, t)) room = Math.min(room, between(s, t) - t.drift);
        if (room < 0.6) continue;
        const clear = Math.min(ELBOW_ROOM, ...all.map((t) => distance(s, t))) + room;
        if (clear > most) [best, most] = [{ ...s, drift: room }, clear];
      }
      if (!best) break;
      mine.push(best);
      all.push(best);
      spots = spots.filter((s) => apart(s, best) || between(s, best) >= 0.6);
    }
    if (mine.length > most.length) most = mine;
    if (most.length === visitors) break;
  }
  return most;
}

/** The part an inside job is worked at: its slot's rack, the fire's flames, or the middle of the module. */
function partOf(module: PlacedModule, job: JobReport): Point {
  if (job.mount?.kind === "slot") return rackCentre(module, job.mount.index);
  const { left, top, width, height } = bounds(module);
  if (job.kind === "fight-fire") return { x: left + 12, y: top + height - 12 };
  return { x: left + width / 2, y: top + height / 2 };
}

/** How far off the hull a spacewalker works, to their middle, how far to each side of the part, and how long they are. */
const SPACEWALK_REACH = 24;
const SPACEWALK_APART = 17;
const SPACEWALK_SIZE = 26;

/** A pair out on a spacewalk: tethered one each side of the part, heads leaning in to it; or by the port a new module is being hooked up at. */
function spacewalkPlace(station: Station, module: PlacedModule, job: JobReport, i: number): Place & { tether: Point } {
  const side = i % 2 === 0 ? -1 : 1;
  const hardpoint = job.mount?.kind === "hardpoint" ? hardpointsOf(station, module)[job.mount.index] : undefined;
  if (!hardpoint) {
    const joint = connectionsOf(station).find((c) => c.a.moduleId === module.id || c.b.moduleId === module.id);
    const seam = joint && edgeFrame(joint.a.port);
    const at = seam && { x: seam.x + seam.out[0] * MODULE_INSET, y: seam.y + seam.out[1] * MODULE_INSET };
    const holds = at && holdsBeside(outsideOf(new Map(station.modules.map((m) => [m.id, m]))), at);
    if (at && holds) {
      const p = holds[i % 2]!;
      return { ...p, heading: Math.atan2(at.y - p.y, at.x - p.x), size: SPACEWALK_SIZE, drift: DRIFT, tether: { x: at.x + (p.x - at.x) * 0.45, y: at.y + (p.y - at.y) * 0.45 } };
    }
    // Built in all round: on its hull.
    const on = { x: module.position.x * CELL + CELL / 2, y: module.position.y * CELL + CELL / 2 };
    return { x: on.x + side * 12, y: on.y, heading: -Math.PI / 2 - side * 0.3, size: SPACEWALK_SIZE, drift: DRIFT, tether: on };
  }
  const f = edgeFrame(hardpoint);
  const off = (out: number, along: number): Point => ({ x: f.x + f.out[0] * out + f.along[0] * along, y: f.y + f.out[1] * out + f.along[1] * along });
  const at = off(SPACEWALK_REACH, side * SPACEWALK_APART);
  const to = off(2, side * 6);
  return { ...at, heading: Math.atan2(to.y - at.y, to.x - at.x), size: SPACEWALK_SIZE, drift: DRIFT, tether: off(0, side * 9) };
}

/** Crew working a job in a spacecraft: at its hatch, between it and the station, heads in, side by side. */
function hatchPlace(module: PlacedModule, i: number, of: number): Place {
  const f = edgeFrame(portsOf(module)[0]!);
  const off = (i - (of - 1) / 2) * 12;
  return { x: f.x + f.out[0] * MODULE_INSET + f.along[0] * off, y: f.y + f.out[1] * MODULE_INSET + f.along[1] * off, heading: Math.atan2(-f.out[1], -f.out[0]), size: 20, drift: 0 };
}

/** The racks someone tends in a module now, as many as are working. */
export const tendedRacks = (station: Station, module: PlacedModule): Point[] => workingRacks(station, module).map((slot) => rackCentre(module, slot));

/** How long before their spacecraft leaves people set off for it, in ticks: a couple of seconds at 10×, and time to float there at 1×. */
const SETS_OFF = 200;

/** Whether this is a Visitor out of their spacecraft. */
export const isVisitor = ({ who }: Pick<CrewFigure, "who">): boolean => who !== undefined && who < 0;
/** Who a spacecraft's Visitors are, from one moment to the next: they have no crew records. */
const visitorId = (craft: ModuleId, i: number): number => -(craft * 100 + i + 1);

/** The module each spacecraft's Visitors may look around now: the one it's docked to, while its hatch is open, it's fit to be in and there's time. */
function hostRooms(station: Station): Map<ModuleId, ModuleId> {
  const rooms = new Map<ModuleId, ModuleId>();
  const crafts = station.modules.filter((m) => isSpacecraft(m.type) && (m.visitors ?? 0) > 0 && !m.attachment);
  if (crafts.length === 0) return rooms;
  const { hosted } = leavingSoon(station, SETS_OFF);
  const ways = doorwaysOf(station);
  for (const craft of crafts) {
    const room = station.modules.find((m) => m.id === ways.get(craft.id)?.[0]?.to);
    if (!room || hosted.has(craft.id) || isSpacecraft(room.type) || isOffline(station, room.id) || inTrouble(station, room)) continue;
    rooms.set(craft.id, room.id);
  }
  return rooms;
}

/** The doorways of a module, the open ones if it has any. */
function doorsOf(station: Station, module: PlacedModule): Point[] {
  const open = doorwaysOf(station).get(module.id) ?? doorwaysOf({ ...station, closedHatches: [] }).get(module.id) ?? [];
  return open.map((d) => d.at);
}

/** Whether a module is burning, or its air is smoky or in the red: only what the player is warned of. */
export function inTrouble(station: Station, module: PlacedModule): boolean {
  return fireIn(station, module.id) !== undefined || badAir(station, module);
}
/** Whether a module's air is smoky, or in the red for anything else. */
export function badAir(station: Station, module: PlacedModule): boolean {
  const air = stationReadings(station).lifeSupport.modules[module.id];
  return air !== undefined && (smokeLevel(air.smoke) !== "ok" || airLevel(air) === "red");
}

/** The jobs being worked, by whom: what moves crew from where they live. */
const jobsOn = (station: Station): JobReport[] => (stationReadings(station).campaign?.jobs ?? []).filter((j) => j.state === "working");

/** Everything the crew's places depend on beyond the modules' layout, as text: while it's the same, so is `crewScene`. Asked for twice a tick, and worked out once. */
export function crewKey(station: Station): string {
  if (keyed?.station === station) return keyed.key;
  const key = JSON.stringify([
    rolesRun(station),
    station.modules.map((m) => [m.crew, m.scientists ?? 0, m.visitors ?? 0]),
    // Who is where, since each keeps their own look (#336).
    station.campaign?.members.map((p) => [p.id, p.moduleId, p.role ?? null]) ?? null,
    jobsOn(station).map((j) => [j.id, j.kind, j.moduleId, j.mount ?? null, j.workersFrom, j.airlock ?? null]),
    // Racks being tended (#384), and Exercise kits running (#389).
    station.modules.map((m) => [workingRacks(station, m), workingKits(station, m)]),
    // Whoever is about to go home, and where Visitors are out (#388).
    [...leavingSoon(station, SETS_OFF).crew],
    [...hostRooms(station)],
    // Fires and bad air (#390).
    station.modules.map((m) => [fireIn(station, m.id)?.size ?? null, badAir(station, m)]),
    station.campaign?.crossing?.sheltered ?? null,
  ]);
  keyed = { station, key };
  return key;
}
let keyed: { station: Station; key: string } | undefined;

interface Person {
  wears: CrewFigure["wears"];
  look: PersonLook;
  who?: number;
  job?: JobReport;
}

/** What stays with someone wherever they are. */
const own = ({ wears, look, who }: Person): Pick<CrewFigure, "wears" | "look" | "who"> => ({ wears, look, ...(who === undefined ? {} : { who }) });

/**
 * Everyone aboard, as figures. Who is in a module comes from its headcount,
 * which the campaign's crew records always match (`tidyCrew`), so the sandbox,
 * which has no records, shows its crew too. In the campaign each keeps the look
 * their record gives them for as long as they're aboard (#336). `onJob` says who
 * was working each job before, so that one ending never swaps the others round.
 */
export function crewScene(station: Station, onJob: ReadonlyMap<number, readonly number[]> = new Map()): CrewScene {
  const figures: CrewFigure[] = [];
  const crowded: CrewScene["crowded"] = [];
  const hidden: CrewScene["hidden"] = [];
  // Crew hurry to shelter, and Visitors out of a room in trouble.
  const sheltering = new Set(station.campaign?.crossing?.sheltered.map((g) => g.to));
  const hide = (people: Person[], moduleId: ModuleId, at: Place, hurry = sheltering.has(moduleId)): void => {
    for (const { who } of people) if (who !== undefined) hidden.push({ who, moduleId, at, ...(hurry ? { hurry: true as const } : {}) });
  };
  const modules = new Map(station.modules.map((m) => [m.id, m]));
  const roles = rolesRun(station);
  const members = crewMembers(station);
  const seed = station.campaign?.seed ?? 0;

  // Each module's crew, engineers first: they're the ones the job queue takes first.
  const free = new Map<ModuleId, Person[]>(
    station.modules.map((m) => {
      const scientists = roles ? scientistsIn(m) : 0;
      const records = members.filter((p) => p.moduleId === m.id);
      return [
        m.id,
        Array.from({ length: m.crew }, (_, i): Person => {
          const role: CrewRole | undefined = !roles ? undefined : i < m.crew - scientists ? "engineer" : "scientist";
          const at = records.findIndex((p) => p.role === role);
          const [record] = at >= 0 ? records.splice(at, 1) : [];
          return { wears: role ?? "general", look: record ? personLook(seed, record.id) : personLook(m.id, i), ...(record ? { who: record.id } : {}) };
        }),
      ];
    }),
  );

  // Crew on jobs leave their module for the job's.
  const workers = new Map<ModuleId, Person[]>();
  /** Takes someone from a module for a job: whoever was on it already, or else the first who isn't on another. */
  const busy = new Set([...onJob].flatMap(([id, who]) => (jobsOn(station).some((j) => j.id === id) ? who : [])));
  const take = (from: ModuleId, jobId: number): Person | undefined => {
    const people = free.get(from) ?? [];
    const was = people.findIndex((p) => p.who !== undefined && onJob.get(jobId)?.includes(p.who));
    // The queue takes engineers first, so whoever stands in must be as good.
    const spare = people.findIndex((p) => p.who === undefined || !busy.has(p.who));
    const at = was >= 0 ? was : spare >= 0 && people[spare]!.wears === people[0]!.wears ? spare : 0;
    return people.splice(at, 1)[0];
  };
  for (const job of jobsOn(station)) {
    const site = modules.get(job.moduleId);
    if (!site) continue;
    job.workersFrom.forEach((from, i) => {
      const person = take(from, job.id);
      if (!person) return;
      if (job.spacewalk) figures.push({ ...own(person), moduleId: site.id, jobId: job.id, doing: "job", outside: true, striped: i % 2 === 0, ...(job.airlock === undefined ? {} : { airlock: job.airlock }), ...spacewalkPlace(station, site, job, i) });
      else workers.set(site.id, [...(workers.get(site.id) ?? []), { ...person, job }]);
    });
  }

  // Those about to go home float to their spacecraft, though they count where they were until it leaves.
  const setOff = new Map<ModuleId, number>();
  const { crew: goingHome } = leavingSoon(station, SETS_OFF);
  for (const [id, people] of goingHome.size > 0 ? free : []) {
    const going = people.filter((p) => p.who !== undefined && goingHome.has(p.who) && goingHome.get(p.who) !== id);
    if (going.length === 0) continue;
    free.set(id, people.filter((p) => !going.includes(p)));
    setOff.set(id, going.length);
    for (const p of going) {
      const craft = modules.get(goingHome.get(p.who!)!)!;
      hide([p], craft.id, hatchPlace(craft, 0, 1));
    }
  }
  const rooms = hostRooms(station);
  const looksRound = new Map<ModuleId, { craft: PlacedModule; person: Person }[]>();
  for (const craft of station.modules) {
    if (!isSpacecraft(craft.type)) continue;
    const people = Array.from({ length: craft.visitors ?? 0 }, (_, i): Person => ({ wears: "civilian", look: personLook(craft.id + 1000, i), who: visitorId(craft.id, i) }));
    const room = rooms.get(craft.id);
    if (room === undefined) hide(people, craft.id, hatchPlace(craft, 0, 1), connectionsOf(station).some(({ a, b }) => [a.moduleId, b.moduleId].includes(craft.id) && [a, b].some((e) => inTrouble(station, modules.get(e.moduleId)!))));
    else looksRound.set(room, [...(looksRound.get(room) ?? []), ...people.map((person) => ({ craft, person }))]);
  }

  for (const m of station.modules) {
    const visitors = Array.from({ length: m.visitors ?? 0 }, (_, i): Person => ({ wears: "civilian", look: personLook(m.id + 1000, i) }));
    const working = workers.get(m.id) ?? [];
    if (isSpacecraft(m.type)) {
      working.forEach((p, i) => figures.push({ ...own(p), moduleId: m.id, ...(p.job ? { jobId: p.job.id } : {}), doing: "job", outside: false, ...hatchPlace(m, i, working.length) }));
      hide(free.get(m.id) ?? [], m.id, hatchPlace(m, 0, 1));
      const aboard = (free.get(m.id) ?? []).length + visitors.length;
      if (aboard > 0) crowded.push({ moduleId: m.id, people: aboard });
      continue;
    }
    const racks = tendedRacks(station, m);
    // Those tending racks, two each: scientists first, as they count for more.
    const off = [...(free.get(m.id) ?? [])].sort((a, b) => Number(b.wears === "scientist") - Number(a.wears === "scientist"));
    const tending = off.splice(0, Math.ceil(racks.length / RACKS_PER_CREW));
    const people: (Person & { doing: CrewFigure["doing"]; part?: Point })[] = [
      ...working.map((p) => ({ ...p, doing: "job" as const, part: partOf(m, p.job!) })),
      ...tending.map((p, i) => ({ ...p, doing: "rack" as const, part: racks[i * RACKS_PER_CREW]! })),
      ...[...off, ...visitors].map((p) => ({ ...p, doing: "rest" as const })),
    ];
    const spots = crewPlaces(m, people.map((p, i) => ({ part: p.part, lean: ((m.id * 5 + i * 7) % 12) * (Math.PI / 6), brave: p.job?.kind === "fight-fire" })), { flames: flamesIn(station, m), doors: badAir(station, m) ? doorsOf(station, m) : undefined });
    const hurry = inTrouble(station, m) ? { hurry: true as const } : {};
    spots.forEach((spot, i) => {
      const p = people[i]!;
      figures.push({ ...own(p), moduleId: m.id, ...(p.job ? { jobId: p.job.id } : {}), doing: p.doing, outside: false, ...hurry, ...spot });
    });
    if (spots.length < people.length) {
      crowded.push({ moduleId: m.id, people: people.length + (setOff.get(m.id) ?? 0) });
      const { left, top, width, height } = bounds(m);
      hide(people.slice(spots.length), m.id, { x: left + width / 2, y: top + height / 2, heading: 0, size: SIZES[SIZES.length - 1]!, drift: 0 });
    }
    // Visitors look around where there's still room: the crew never make way for them.
    const looking = looksRound.get(m.id) ?? [];
    const spare = looking.length === 0 || spots.length < people.length ? [] : visitorPlaces(m, spots, looking.length);
    looking.forEach(({ craft, person }, i) => {
      const spot = spare[i];
      if (spot) figures.push({ ...own(person), moduleId: m.id, doing: "rest", outside: false, ...spot });
      else hide([person], craft.id, hatchPlace(craft, 0, 1));
    });
  }
  return { figures, crowded, hidden };
}

let crowds: { key: string; crowded: CrewScene["crowded"] } | undefined;
/** The modules with more people than are shown, and how many are in each. Worked out again only when who is where changes. */
export function crowdedModules(station: Station): CrewScene["crowded"] {
  const key = JSON.stringify([station.modules.map((m) => [m.id, m.type, m.rotation, m.position.x, m.position.y, m.formerPorts ?? null, m.slots]), crewKey(station)]);
  if (crowds?.key !== key) crowds = { key, crowded: crewScene(station).crowded };
  return crowds.crowded;
}

/**
 * How far a figure has drifted at this moment (#337): `clock` is real time in
 * tenths of a second, stopped while the game is paused. Slight and slow, each
 * in their own time, and never further than there's room for them, whichever end of them you look at.
 */
export function driftAt({ drift, x, y }: Pick<CrewFigure, "drift" | "x" | "y">, clock: number, still: boolean): { x: number; y: number; turn: number } {
  if (still || drift <= 0) return { x: 0, y: 0, turn: 0 };
  const own = x * 0.37 + y * 0.61;
  return { x: Math.sin(clock * 0.07 + own) * drift * 0.42, y: Math.cos(clock * 0.053 + own * 1.7) * drift * 0.42, turn: Math.sin(clock * 0.041 + own * 2.3) * drift * 0.045 };
}
