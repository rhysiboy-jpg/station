// Jobs: crew time as one ordered queue (ADR 0008). Installing equipment from
// the cargo hold and taking it out again are jobs; crew take the next job they
// can reach, one each, and a crew member on a job isn't tending lab racks.
// Campaign only.
import { EQUIPMENT_TYPES, JOB_TICKS, MODULE_TYPES, type EquipmentTypeId } from "./content";
import type { MountRef } from "./equipment";
import { networksOf } from "./networks";
import { connectionsOf } from "./placement";
import { isOffline, type ModuleId, type PlacedModule, type Station } from "./station";

export type JobKind = keyof typeof JOB_TICKS;

export interface Job {
  id: number;
  kind: JobKind;
  moduleId: ModuleId;
  mount: MountRef;
  equipment: EquipmentTypeId;
  /** Ticks of crew time spent on it so far. */
  progress: number;
}

export interface JobReport extends Job {
  /** Ticks of crew time it needs in all. */
  duration: number;
  /** Working: crew are on it. Waiting: no crew free who can reach it. Paused: its module is offline. */
  state: "working" | "waiting" | "paused";
  /** The module the crew member working on it came from. */
  workerFrom: ModuleId | null;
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
  | "needs-spacewalk"
  | "no-such-job";

type Result = { ok: true; station: Station } | { ok: false; reason: JobRejection; message: string };
const refuse = (reason: JobRejection, message: string): Result => ({ ok: false, reason, message });

/**
 * Who works on what this tick, from the tick's starting state: jobs in queue
 * order, each taking the free crew member who can reach its module first, the
 * fewest connections away through the air network (lowest module id on a tie).
 */
export function jobAssignments(station: Station): { workers: Map<number, ModuleId>; busy: Record<ModuleId, number> } {
  const workers = new Map<number, ModuleId>();
  const busy: Record<ModuleId, number> = {};
  const jobs = station.campaign?.jobs ?? [];
  if (jobs.length === 0) return { workers, busy };

  const free = new Map(station.modules.filter((m) => m.crew > 0 && !isOffline(station, m.id)).map((m) => [m.id, m.crew]));
  const neighbours = airNeighbours(station);
  for (const job of jobs) {
    if (!station.modules.some((m) => m.id === job.moduleId) || isOffline(station, job.moduleId)) continue;
    const from = nearest(job.moduleId, neighbours, (id) => (free.get(id) ?? 0) > 0);
    if (from === undefined) continue;
    free.set(from, (free.get(from) ?? 0) - 1);
    busy[from] = (busy[from] ?? 0) + 1;
    workers.set(job.id, from);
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
  return (station.campaign?.jobs ?? []).map((job) => ({
    ...job,
    duration: JOB_TICKS[job.kind],
    state: workers.has(job.id) ? "working" : isOffline(station, job.moduleId) ? "paused" : "waiting",
    workerFrom: workers.get(job.id) ?? null,
  }));
}

const sameMount = (a: MountRef, b: MountRef) => a.kind === b.kind && a.index === b.index;

function slotOf(station: Station, moduleId: ModuleId, mount: MountRef): { module: PlacedModule; current: EquipmentTypeId | null } | Result {
  const module = station.modules.find((m) => m.id === moduleId);
  if (!module) return refuse("no-such-module", "There's no such module.");
  if (mount.kind === "hardpoint") {
    return refuse("needs-spacewalk", "External equipment is fitted on a spacewalk, which comes with the next part of the campaign.");
  }
  if (!Number.isInteger(mount.index) || mount.index < 0 || mount.index >= module.slots.length) {
    return refuse("no-such-slot", `The ${MODULE_TYPES[module.type].name.toLowerCase()} has no such slot.`);
  }
  return { module, current: module.slots[mount.index] ?? null };
}

function addJob(station: Station, job: Omit<Job, "id" | "progress">, cargo: NonNullable<Station["campaign"]>["cargo"]): Result {
  const c = station.campaign as NonNullable<Station["campaign"]>;
  if (c.jobs.some((j) => j.moduleId === job.moduleId && sameMount(j.mount, job.mount))) {
    return refuse("slot-taken", "There's already a job queued for that slot.");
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
  if (EQUIPMENT_TYPES[equipment].mount === "external" && mount.kind === "slot") {
    return refuse("wrong-mount", `A ${EQUIPMENT_TYPES[equipment].name.toLowerCase()} goes on a hardpoint, not in a slot.`);
  }
  const slot = slotOf(station, moduleId, mount);
  if ("ok" in slot) return slot;
  if (slot.current) return refuse("slot-full", "That slot is full. Queue a removal first.");
  const held = c.cargo.equipment[equipment] ?? 0;
  if (held < 1) return refuse("not-in-hold", `There's no ${EQUIPMENT_TYPES[equipment].name.toLowerCase()} in the cargo hold. Order one on a launch.`);
  return addJob(station, { kind: "install", moduleId, mount, equipment }, { ...c.cargo, equipment: { ...c.cargo.equipment, [equipment]: held - 1 } });
}

/** Queues taking a piece of equipment out, back to the hold. */
export function queueRemoval(station: Station, moduleId: ModuleId, mount: MountRef): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Jobs are part of the campaign. In the sandbox, remove equipment straight away.");
  const slot = slotOf(station, moduleId, mount);
  if ("ok" in slot) return slot;
  if (!slot.current) return refuse("slot-empty", "That slot is empty.");
  return addJob(station, { kind: "removal", moduleId, mount, equipment: slot.current }, c.cargo);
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
    if (progress < JOB_TICKS[job.kind]) {
      jobs.push({ ...job, progress });
      continue;
    }
    modules = modules.map((m) => {
      if (m.id !== job.moduleId) return m;
      const slots = [...m.slots];
      slots[job.mount.index] = job.kind === "install" ? job.equipment : null;
      return { ...m, slots };
    });
    if (job.kind === "removal") equipment[job.equipment] = (equipment[job.equipment] ?? 0) + 1;
  }
  return { ...after, modules, campaign: { ...c, jobs, cargo: { ...c.cargo, equipment } } };
}
