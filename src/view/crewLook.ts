// Where each person aboard is drawn in the Illustrated look (#270): one figure
// each, standing in their module, at the part while they work a job, or out
// along the hull on a spacewalk. Placed, never walking. Pure: read from the
// station's crew and its job queue, with no Pixi.
import { hardpointsOf, isSpacecraft, MODULE_TYPES, portsOf, rolesRun, scientistsIn, stationReadings, type JobReport, type ModuleId, type PlacedModule, type Station } from "../sim";
import { bounds, CELL, bunkRects, edgeFrame, slotRect, tankRects, type Point } from "./geometry";

export interface CrewFigure extends Point {
  /** The module they stand in, or are working on from outside. */
  moduleId: ModuleId;
  /** Their role's patch (general before roles run), or civilian clothes for visitors and tourists. */
  wears: "general" | "scientist" | "engineer" | "civilian";
  /** The way they face, in radians: 0 is right, a quarter turn is down. */
  facing: number;
  /** The job they're working. */
  jobId?: number;
  /** Out on a spacewalk. */
  outside: boolean;
}

export interface CrewScene {
  figures: CrewFigure[];
  /** Modules with more people than figures fit: how many are in each, drawn as a number instead. */
  crowded: { moduleId: ModuleId; people: number }[];
}

/** Room each figure takes: how far apart they stand, and half their width and depth. */
const PITCH_X = 11;
const PITCH_Y = 13;
const HALF_WIDTH = 5;
const HALF_DEPTH = 4;
/** How far a figure keeps from the hull, to its middle. */
const EDGE = 10;
/** How far apart people off duty like to be, when there's room. */
const ELBOW_ROOM = 30;
/** How far off the hull a spacewalker works, to their middle, and how far apart a pair stands. */
export const SPACEWALK_REACH = 9;
const SPACEWALK_APART = 9;

/**
 * The places in a module where a figure can stand: a grid inside the hull,
 * clear of its racks, its airlock's mark and its name.
 */
export function standingSpots(module: PlacedModule): Point[] {
  const type = MODULE_TYPES[module.type];
  if (!type.pressurised) return [];
  const { left, top, width, height } = bounds(module);
  const columns = Math.floor((width - EDGE * 2) / PITCH_X) + 1;
  const rows = Math.floor((height - EDGE * 2) / PITCH_Y) + 1;
  // Spread to fill the module, so the first and last stand by its walls.
  const at = (i: number, n: number, length: number) => (n > 1 ? EDGE + ((length - EDGE * 2) * i) / (n - 1) : length / 2);
  // The name's plate, along the module's long side.
  const vertical = height > width;
  const name = { along: (type.short.length * 7 + 4) / 2, across: 5 };
  const label = vertical ? { x: name.across, y: name.along } : { x: name.along, y: name.across };
  // In a module one cell across there's no room to spare: the plate, drawn on top, may cover a figure's edge.
  const gap = Math.min(width, height) > CELL ? 2 : -2;
  const fittings = [...module.slots.map((_, i) => slotRect(module, i)), ...bunkRects(module), ...tankRects(module)];
  const broad = isSpacecraft(module.type) ? (portsOf(module)[0]?.side ?? "east") : undefined;

  const spots: Point[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const x = at(c, columns, width);
      const y = at(r, rows, height);
      const reach = 1;
      if (fittings.some((f) => left + x + HALF_WIDTH - reach > f.x && left + x - HALF_WIDTH + reach < f.x + f.w && top + y + HALF_DEPTH - reach > f.y && top + y - HALF_DEPTH + reach < f.y + f.h)) continue;
      if (Math.abs(x - width / 2) < label.x + HALF_WIDTH + gap && Math.abs(y - height / 2) < label.y + HALF_DEPTH + gap) continue;
      if (broad && !insideCapsule(x, y, width, height, broad)) continue;
      spots.push({ x: left + x, y: top + y });
    }
  }
  return spots;
}

/** Whether a figure fits in a capsule here: it tapers by 22% a side, away from its docking port. */
function insideCapsule(x: number, y: number, width: number, height: number, broad: "north" | "east" | "south" | "west"): boolean {
  const across = broad === "east" || broad === "west";
  const along = across ? x / width : y / height;
  const taper = broad === "east" || broad === "south" ? 1 - along : along;
  const size = across ? height : width;
  const from = across ? y : x;
  const inset = size * 0.22 * taper + (across ? HALF_DEPTH - 1 : HALF_WIDTH - 1);
  return from >= inset && from <= size - inset;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** The part an inside job is worked at: its slot's rack, the fire's flames, or the middle of the module. */
function partOf(module: PlacedModule, job: JobReport): Point {
  if (job.mount?.kind === "slot") {
    const r = slotRect(module, job.mount.index);
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  }
  const { left, top, width, height } = bounds(module);
  if (job.kind === "fight-fire") return { x: left + 12, y: top + height - 12 };
  return { x: left + width / 2, y: top + height / 2 };
}

/** A pair out on a spacewalk: side by side off the hull, facing the hardpoint; or on the hull, for a hook-up. */
function spacewalkSpot(station: Station, module: PlacedModule, job: JobReport, i: number): { x: number; y: number; facing: number } {
  const off = (i % 2 === 0 ? -1 : 1) * SPACEWALK_APART;
  const hardpoint = job.mount?.kind === "hardpoint" ? hardpointsOf(station, module)[job.mount.index] : undefined;
  if (!hardpoint) return { x: module.position.x * CELL + CELL / 2 + off, y: module.position.y * CELL + CELL / 2, facing: -Math.PI / 2 };
  const f = edgeFrame(hardpoint);
  return {
    x: f.x + f.out[0] * SPACEWALK_REACH + f.along[0] * off,
    y: f.y + f.out[1] * SPACEWALK_REACH + f.along[1] * off,
    facing: Math.atan2(-f.out[1], -f.out[0]),
  };
}

/** The jobs being worked, by whom: what moves crew from where they live. */
const jobsOn = (station: Station): JobReport[] => (stationReadings(station).campaign?.jobs ?? []).filter((j) => j.state === "working");

/** Everything the crew's places depend on beyond the modules' layout, cheap to work out: while it's the same, so is `crewScene`. */
export function crewKey(station: Station): unknown[] {
  return [
    rolesRun(station),
    station.modules.map((m) => [m.crew, m.scientists ?? 0, m.visitors ?? 0]),
    jobsOn(station).map((j) => [j.id, j.kind, j.moduleId, j.mount ?? null, j.workersFrom]),
  ];
}

interface Person {
  wears: CrewFigure["wears"];
  job?: JobReport;
}

/**
 * Everyone aboard, as figures. Who is in a module comes from its headcount,
 * which the campaign's crew records always match (`tidyCrew`), so the sandbox,
 * which has no records, shows its crew too.
 */
export function crewScene(station: Station): CrewScene {
  const figures: CrewFigure[] = [];
  const crowded: CrewScene["crowded"] = [];
  const modules = new Map(station.modules.map((m) => [m.id, m]));
  const roles = rolesRun(station);

  // Each module's crew, engineers first: they're the ones the job queue takes first.
  const free = new Map<ModuleId, Person[]>(
    station.modules.map((m) => {
      const scientists = roles ? scientistsIn(m) : 0;
      return [m.id, Array.from({ length: m.crew }, (_, i): Person => ({ wears: !roles ? "general" : i < m.crew - scientists ? "engineer" : "scientist" }))];
    }),
  );

  // Crew on jobs leave their module for the job's.
  const workers = new Map<ModuleId, Person[]>();
  for (const job of jobsOn(station)) {
    const site = modules.get(job.moduleId);
    if (!site) continue;
    job.workersFrom.forEach((from, i) => {
      const person = free.get(from)?.shift();
      if (!person) return;
      if (job.spacewalk) figures.push({ moduleId: site.id, wears: person.wears, jobId: job.id, outside: true, ...spacewalkSpot(station, site, job, i) });
      else workers.set(site.id, [...(workers.get(site.id) ?? []), { ...person, job }]);
    });
  }

  for (const m of station.modules) {
    const visitors = Array.from({ length: m.visitors ?? 0 }, (): Person => ({ wears: "civilian" }));
    const people = [...(workers.get(m.id) ?? []), ...(free.get(m.id) ?? []), ...visitors];
    if (people.length === 0) continue;
    const spots = standingSpots(m);
    if (people.length > spots.length) {
      crowded.push({ moduleId: m.id, people: people.length });
      continue;
    }
    const taken: Point[] = [];
    people.forEach((person, i) => {
      const part = person.job ? partOf(m, person.job) : undefined;
      // At the part; or with room round them, as near the module's middle as that allows.
      const { left, top, width, height } = bounds(m);
      const middle = { x: left + width / 2, y: top + height / 2 };
      const crush = (s: Point) => Math.max(0, ELBOW_ROOM - Math.min(...taken.map((t) => distance(s, t)), ELBOW_ROOM));
      const cost = (s: Point) => (part ? distance(s, part) : crush(s) * 1000 + distance(s, middle));
      const spot = spots.filter((s) => !taken.includes(s)).reduce((best, s) => (cost(s) < cost(best) - 1e-6 ? s : best));
      taken.push(spot);
      figures.push({
        moduleId: m.id,
        wears: person.wears,
        // Facing the part; or up or down, as each takes least width, at a slant where there's room.
        facing: part ? Math.atan2(part.y - spot.y, part.x - spot.x) : ((m.id + i) % 2 === 0 ? -1 : 1) * (Math.PI / 2) + (width > CELL ? ((i % 3) - 1) * 0.35 : 0),
        ...(person.job ? { jobId: person.job.id } : {}),
        outside: false,
        ...spot,
      });
    });
  }
  return { figures, crowded };
}
