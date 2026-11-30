// Jobs: crew time as one ordered queue (ADR 0008). Installing equipment from
// the cargo hold and taking it out again are jobs; crew take the next job they
// can reach, and a crew member on a job isn't tending lab racks. Inside work
// takes one crew member; external equipment is fitted on a spacewalk, by two
// crew out of an airlock. Campaign only.
import { EQUIPMENT_TYPES, JOB_TICKS, MODULE_TYPES, SPACEWALK, type EquipmentTypeId } from "./content";
import { hardpointsOf, type MountRef } from "./equipment";
import { facingCell, footprintOf } from "./geometry";
import { networksOf } from "./networks";
import { connectionsOf } from "./placement";
import { isOffline, type ModuleId, type PlacedModule, type Station } from "./station";

export type JobKind = keyof typeof JOB_TICKS;

export interface Job {
  id: number;
  kind: JobKind;
  moduleId: ModuleId;
  /** A slot is inside work; a hardpoint is a spacewalk. */
  mount: MountRef;
  equipment: EquipmentTypeId;
  /** Ticks of work spent on it so far. */
  progress: number;
  /** Ticks of work it needs in all, fixed when it's queued. */
  duration: number;
}

export interface JobReport extends Job {
  spacewalk: boolean;
  /**
   * Working: crew are on it. Waiting: not enough crew free who can reach it.
   * Paused: its module is offline, or a spacewalk has no airlock online.
   */
  state: "working" | "waiting" | "paused";
  /** The modules the crew working on it came from, one entry per crew member. */
  workersFrom: ModuleId[];
}

export type JobRejection =
  | "sandbox"
  | "no-such-module"
  | "no-such-slot"
  | "not-in-hold"
  | "slot-full"
  | "slot-empty"
  | "slot-taken"
  | "wrong-mount"
  | "blocked"
  | "no-airlock"
  | "no-such-job";

type Result = { ok: true; station: Station } | { ok: false; reason: JobRejection; message: string };
const refuse = (reason: JobRejection, message: string): Result => ({ ok: false, reason, message });

const isSpacewalk = (job: { mount: MountRef }) => job.mount.kind === "hardpoint";

/** Online airlocks, nearest first to the cell a hardpoint faces, with their grid distance. */
function airlocksFor(station: Station, moduleId: ModuleId, hardpoint: number): { id: ModuleId; cells: number }[] {
  const module = station.modules.find((m) => m.id === moduleId);
  const position = module && hardpointsOf(station, module)[hardpoint];
  if (!position) return [];
  const target = facingCell(position);
  return station.modules
    .filter((m) => MODULE_TYPES[m.type].airlock && !isOffline(station, m.id))
    .map((m) => ({ id: m.id, cells: Math.min(...footprintOf(m).map((c) => Math.abs(c.x - target.x) + Math.abs(c.y - target.y))) }))
    .sort((a, b) => a.cells - b.cells || a.id - b.id);
}

/**
 * How long a spacewalk to this hardpoint takes, in ticks: a base time, plus
 * more for each grid cell between the nearest airlock and the cell it faces.
 * Null if there's no airlock online.
 */
export function spacewalkTicks(station: Station, moduleId: ModuleId, hardpoint: number): number | null {
  const nearestAirlock = airlocksFor(station, moduleId, hardpoint)[0];
  return nearestAirlock ? SPACEWALK.baseTicks + SPACEWALK.perCellTicks * nearestAirlock.cells : null;
}

/**
 * Who works on what this tick, from the tick's starting state. Jobs go in queue
 * order; each is taken by whoever can reach it first, the fewest connections
 * away through the air network (lowest module id on a tie). Inside work needs
 * one crew member who can reach its module; a spacewalk needs two who can
 * reach an airlock, or waits without holding anyone.
 */
export function jobAssignments(station: Station): { workers: Map<number, ModuleId[]>; busy: Record<ModuleId, number> } {
  const workers = new Map<number, ModuleId[]>();
  const busy: Record<ModuleId, number> = {};
  const jobs = station.campaign?.jobs ?? [];
  if (jobs.length === 0) return { workers, busy };

  const free = new Map(station.modules.filter((m) => m.crew > 0 && !isOffline(station, m.id)).map((m) => [m.id, m.crew]));
  const neighbours = airNeighbours(station);
  const take = (start: ModuleId, count: number): ModuleId[] | undefined => {
    const trial = new Map(free);
    const taken: ModuleId[] = [];
    while (taken.length < count) {
      const from = nearest(start, neighbours, (id) => (trial.get(id) ?? 0) > 0);
      if (from === undefined) return undefined;
      trial.set(from, (trial.get(from) ?? 0) - 1);
      taken.push(from);
    }
    for (const id of taken) free.set(id, (free.get(id) ?? 0) - 1);
    return taken;
  };

  for (const job of jobs) {
    if (!station.modules.some((m) => m.id === job.moduleId) || isOffline(station, job.moduleId)) continue;
    let crew: ModuleId[] | undefined;
    if (isSpacewalk(job)) {
      for (const airlock of airlocksFor(station, job.moduleId, job.mount.index)) {
        crew = take(airlock.id, SPACEWALK.crew);
        if (crew) break;
      }
    } else {
      crew = take(job.moduleId, 1);
    }
    if (!crew) continue;
    for (const id of crew) busy[id] = (busy[id] ?? 0) + 1;
    workers.set(job.id, crew);
  }
  return { workers, busy };
}

/** Each module's neighbours across the air network's connections. */
function airNeighbours(station: Station): Map<ModuleId, ModuleId[]> {
  const neighbours = new Map<ModuleId, ModuleId[]>();
  for (const network of networksOf(station, "air")) {
    const members = new Set(network.moduleIds);
    for (const id of members) neighbours.set(id, []);
    for (const { a, b } of connectionsOf(station)) {
      if (!members.has(a.moduleId) || !members.has(b.moduleId)) continue;
      neighbours.get(a.moduleId)?.push(b.moduleId);
      neighbours.get(b.moduleId)?.push(a.moduleId);
    }
  }
  return neighbours;
}

/** The nearest module to `start` (itself first) that passes `test`, by breadth-first search; lowest id among equals. */
function nearest(start: ModuleId, neighbours: Map<ModuleId, ModuleId[]>, test: (id: ModuleId) => boolean): ModuleId | undefined {
  const seen = new Set([start]);
  let ring = [start];
  while (ring.length > 0) {
    const found = ring.filter(test).sort((x, y) => x - y)[0];
    if (found !== undefined) return found;
    const next: ModuleId[] = [];
    for (const id of ring) {
      for (const n of neighbours.get(id) ?? []) {
        if (seen.has(n)) continue;
        seen.add(n);
        next.push(n);
      }
    }
    ring = next;
  }
  return undefined;
}

/** Crew in each module free to tend lab racks: those not on a job. */
export function crewTending(station: Station, module: PlacedModule): number {
  if (!station.campaign || station.campaign.jobs.length === 0) return module.crew;
  return module.crew - (jobAssignments(station).busy[module.id] ?? 0);
}

export function jobReports(station: Station): JobReport[] {
  const { workers } = jobAssignments(station);
  return (station.campaign?.jobs ?? []).map((job) => {
    const crew = workers.get(job.id);
    const stopped =
      isOffline(station, job.moduleId) || (isSpacewalk(job) && airlocksFor(station, job.moduleId, job.mount.index).length === 0);
    return { ...job, spacewalk: isSpacewalk(job), state: crew ? "working" : stopped ? "paused" : "waiting", workersFrom: crew ?? [] };
  });
}

const sameMount = (a: MountRef, b: MountRef) => a.kind === b.kind && a.index === b.index;

/** The mount a job targets, what's on it now, and how long the work takes. */
function mountOf(
  station: Station,
  moduleId: ModuleId,
  mount: MountRef,
  kind: JobKind,
): { module: PlacedModule; current: EquipmentTypeId | null; duration: number } | Result {
  const module = station.modules.find((m) => m.id === moduleId);
  if (!module) return refuse("no-such-module", "There's no such module.");
  const name = MODULE_TYPES[module.type].name.toLowerCase();
  if (mount.kind === "slot") {
    if (!Number.isInteger(mount.index) || mount.index < 0 || mount.index >= module.slots.length) {
      return refuse("no-such-slot", `The ${name} has no such slot.`);
    }
    return { module, current: module.slots[mount.index] ?? null, duration: JOB_TICKS[kind] };
  }
  const hardpoint = hardpointsOf(station, module)[mount.index];
  if (!Number.isInteger(mount.index) || !hardpoint) return refuse("no-such-slot", `The ${name} has no such hardpoint.`);
  const duration = spacewalkTicks(station, moduleId, mount.index);
  if (duration === null) return refuse("no-airlock", "Spacewalks start from an airlock, and none is online.");
  if (kind === "install" && !hardpoint.equipment) {
    if (hardpoint.blocked) return refuse("blocked", "That hardpoint is blocked: another module is attached on that face.");
    if (hardpoint.taken) return refuse("blocked", "Other equipment already hangs in the cell that hardpoint faces.");
  }
  return { module, current: hardpoint.equipment, duration };
}

function addJob(station: Station, job: Omit<Job, "id" | "progress">, cargo: NonNullable<Station["campaign"]>["cargo"]): Result {
  const c = station.campaign as NonNullable<Station["campaign"]>;
  if (c.jobs.some((j) => j.moduleId === job.moduleId && sameMount(j.mount, job.mount))) {
    return refuse("slot-taken", `There's already a job queued for that ${job.mount.kind}.`);
  }
  return {
    ok: true,
    station: { ...station, campaign: { ...c, cargo, jobs: [...c.jobs, { ...job, id: c.nextJobId, progress: 0 }], nextJobId: c.nextJobId + 1 } },
  };
}

/** Queues installing a piece of equipment from the hold, reserving it. */
export function queueInstall(station: Station, moduleId: ModuleId, mount: MountRef, equipment: EquipmentTypeId): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Jobs are part of the campaign. In the sandbox, fit equipment straight away.");
  if (!(equipment in EQUIPMENT_TYPES)) return refuse("not-in-hold", "That isn't equipment the game knows.");
  const type = EQUIPMENT_TYPES[equipment];
  if ((type.mount === "external") !== (mount.kind === "hardpoint")) {
    return refuse("wrong-mount", `A ${type.name.toLowerCase()} goes ${type.mount === "external" ? "on a hardpoint" : "in a slot"}.`);
  }
  const target = mountOf(station, moduleId, mount, "install");
  if ("ok" in target) return target;
  if (target.current) return refuse("slot-full", `That ${mount.kind} is in use. Queue a removal first.`);
  const held = c.cargo.equipment[equipment] ?? 0;
  if (held < 1) return refuse("not-in-hold", `There's no ${type.name.toLowerCase()} in the cargo hold. Order one on a launch.`);
  return addJob(
    station,
    { kind: "install", moduleId, mount, equipment, duration: target.duration },
    { ...c.cargo, equipment: { ...c.cargo.equipment, [equipment]: held - 1 } },
  );
}

/** Queues taking a piece of equipment out, back to the hold. */
export function queueRemoval(station: Station, moduleId: ModuleId, mount: MountRef): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Jobs are part of the campaign. In the sandbox, remove equipment straight away.");
  const target = mountOf(station, moduleId, mount, "removal");
  if ("ok" in target) return target;
  if (!target.current) return refuse("slot-empty", `That ${mount.kind} is empty.`);
  return addJob(station, { kind: "removal", moduleId, mount, equipment: target.current, duration: target.duration }, c.cargo);
}

export function cancelJob(station: Station, jobId: number): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Jobs are part of the campaign.");
  const job = c.jobs.find((j) => j.id === jobId);
  if (!job) return refuse("no-such-job", "There's no such job.");
  const equipment = { ...c.cargo.equipment };
  if (job.kind === "install") equipment[job.equipment] = (equipment[job.equipment] ?? 0) + 1;
  return { ok: true, station: { ...station, campaign: { ...c, cargo: { ...c.cargo, equipment }, jobs: c.jobs.filter((j) => j !== job) } } };
}

export function moveJob(station: Station, jobId: number, to: number): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Jobs are part of the campaign.");
  const job = c.jobs.find((j) => j.id === jobId);
  if (!job) return refuse("no-such-job", "There's no such job.");
  const rest = c.jobs.filter((j) => j !== job);
  const index = Math.max(0, Math.min(rest.length, Math.floor(to)));
  return { ok: true, station: { ...station, campaign: { ...c, jobs: [...rest.slice(0, index), job, ...rest.slice(index)] } } };
}

/**
 * One tick of work, assigned from the tick's starting state (`before`) and
 * applied to the station after its systems have run. Finished installs fit
 * their equipment; finished removals return it to the hold.
 */
export function stepJobs(before: Station, after: Station): Station {
  const c = after.campaign;
  if (!c || c.jobs.length === 0) return after;
  const { workers } = jobAssignments(before);
  let modules = after.modules;
  const equipment = { ...c.cargo.equipment };
  const jobs: Job[] = [];
  for (const job of c.jobs) {
    const progress = job.progress + (workers.has(job.id) ? 1 : 0);
    if (progress < job.duration) {
      jobs.push({ ...job, progress });
      continue;
    }
    const fitted = job.kind === "install" ? job.equipment : null;
    modules = modules.map((m) => {
      if (m.id !== job.moduleId) return m;
      if (job.mount.kind === "slot") return { ...m, slots: m.slots.map((e, i) => (i === job.mount.index ? fitted : e)) };
      return { ...m, hardpoints: m.hardpoints.map((e, i) => (i === job.mount.index ? fitted : e)) };
    });
    if (job.kind === "removal") equipment[job.equipment] = (equipment[job.equipment] ?? 0) + 1;
  }
  return { ...after, modules, campaign: { ...c, jobs, cargo: { ...c.cargo, equipment } } };
}
