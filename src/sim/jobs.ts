// Jobs: crew time as one ordered queue (ADR 0008). Installing equipment from
// the cargo hold, taking it out again, hooking up a newly docked module, and
// unloading a docked cargo ship are jobs; crew take the next job they can reach, and a crew member on a job
// isn't tending lab racks. Inside work takes one crew member; external
// equipment and hook-ups are spacewalks, by two crew out of an airlock.
// Campaign only.
import { blocOf } from "./blocs";
import { moneyMoved } from "./money";
import { CARGO_SHIP, CREW_ROLES, EQUIPMENT_TYPES, FATIGUE, FIRE, type EquipmentType, isSpacecraft, JOB_TICKS, MODULE_TYPES, PATCH_SPARES, REFIT_SPARES, REPAIR_SPARES, ROBOTIC_ARM, SERVICE_SPARES, SPACEWALK, WORKSHOP, WORLD, type EquipmentTypeId } from "./content";
import { isDamaged } from "./debris";
import { heldPieces, putPiece, takePiece, withoutWorn } from "./hold";
import type { CargoHold } from "./campaign";
import { equipmentName, hardpointFacing, hardpointsOf, mountKey, spanPartner, SPIN_ENVELOPE_HARDPOINT, wideMountProblem, type MountRef } from "./equipment";
import { approachHardpoint } from "./approach";
import { facingCell, footprintOf, type GridCell } from "./geometry";
import { networksOf } from "./networks";
import { connectionsFor, connectionsOf, hatchKey } from "./placement";
import { isUpkeep, rolesRun, scientistsIn } from "./roles";
import { isOffline, type ModuleId, type PlacedModule, type Station } from "./station";
import { remembered } from "./memo";
import type { CrewMember } from "./crewRecords";
import { isWorkshop } from "./workshop";
import { fatigueOrbits, fatigueRuns, isFatigued } from "./fatigue";

/** Find leak and Patch (#156): crew search a module for a hidden Leak, and patch a found one with Spare parts. */
export type JobKind = "install" | "removal" | "hook-up" | "unload" | "find-leak" | "patch" | "repair" | "service" | "fight-fire" | "refit" | "review" | "make-extinguisher";

export interface Job {
  id: number;
  kind: JobKind;
  moduleId: ModuleId;
  /** Install and removal: a slot is inside work, a hardpoint a spacewalk. None for a hook-up or an unload. */
  mount?: MountRef;
  equipment?: EquipmentTypeId;
  /** Ticks of work spent on it so far. */
  progress: number;
  /** Ticks of work it needs in all, fixed when it's queued. */
  duration: number;
  /** External work by the robotic arm rather than a spacewalk: no crew, one job at a time. */
  method?: "arm";
  /** kg of Spare parts taken from the hold for it, given back if it's cancelled (#156). */
  spares?: number;
  /** Extinguishers taken from the hold for it, given back if it's cancelled (#165). */
  extinguishers?: number;
  /** $M paid for it, given back if it's cancelled (#201): an Independent review's fee. */
  money?: number;
  /**
   * The wear of the piece it took from the hold (#230): an install fits it with this wear, and a service in the
   * hold clears it. Given back with the piece if it's cancelled. None for an unworn piece.
   */
  wear?: number;
}

/** A job that took a piece of equipment out of the hold: an install, or a service in the hold (#230). */
const tookPiece = (job: Job): boolean => !!job.equipment && (job.kind === "install" || (job.kind === "service" && job.mount === undefined));

export interface JobReport extends Job {
  spacewalk: boolean;
  /**
   * Working: crew are on it. Waiting: not enough crew free who can reach it.
   * Paused: its module is offline, or a spacewalk has no airlock online.
   */
  state: "working" | "waiting" | "paused";
  /** The modules the crew working on it came from, one entry per crew member. */
  workersFrom: ModuleId[];
  /** Waiting only because a closed hatch keeps crew from it (#154). */
  behindHatch: boolean;
  /** An engineer is on this upkeep job, doing it a quarter faster (#172). */
  engineerSpeed: boolean;
  /** Fatigued crew are on it, doing it slower (#236). */
  fatigued: boolean;
}

export type JobRejection =
  | "sandbox"
  | "long-run"
  | "no-such-module"
  | "no-such-slot"
  | "not-in-hold"
  | "slot-full"
  | "slot-empty"
  | "slot-taken"
  | "wrong-mount"
  | "blocked"
  | "in-approach"
  | "no-airlock"
  | "hook-up-needed"
  | "unload-needed"
  | "no-arm"
  | "no-such-job"
  | "no-leak"
  | "no-spares"
  | "not-damaged"
  | "not-worn"
  | "no-fire"
  | "not-burnt-out"
  | "no-extinguishers"
  | "no-scrutiny"
  | "no-money"
  | "built-in";

type Result = { ok: true; station: Station } | { ok: false; reason: JobRejection; message: string };
const refuse = (reason: JobRejection, message: string): Result => ({ ok: false, reason, message });

/**
 * Leak work and fighting a fire (#165) go into a module whatever its state: it
 * may be offline for want of air or for smoke, and that's why crew are there.
 */
const leakWork = (job: Pick<Job, "kind">) => job.kind === "find-leak" || job.kind === "patch" || job.kind === "fight-fire" || job.kind === "refit";

const isSpacewalk = (job: Pick<Job, "kind" | "mount" | "method">) =>
  job.method !== "arm" && (job.kind === "hook-up" || job.mount?.kind === "hardpoint");

/** Where a spacewalk works: the cell a hardpoint faces, or the outside of a module being hooked up. */
function worksiteOf(station: Station, moduleId: ModuleId, hardpoint?: number): GridCell[] {
  const module = station.modules.find((m) => m.id === moduleId);
  if (!module) return [];
  if (hardpoint === undefined) return footprintOf(module);
  const position = hardpointsOf(station, module)[hardpoint];
  return position ? [facingCell(position)] : [];
}

/** Online, fully joined airlocks, nearest first to a worksite, with their grid distance. */
function airlocksNear(station: Station, worksite: GridCell[]): { id: ModuleId; cells: number }[] {
  if (worksite.length === 0) return [];
  const distance = (a: GridCell, b: GridCell) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  return station.modules
    .filter((m) => MODULE_TYPES[m.type].airlock && !isOffline(station, m.id) && !m.attachment)
    .map((m) => ({ id: m.id, cells: Math.min(...footprintOf(m).flatMap((c) => worksite.map((w) => distance(c, w)))) }))
    .sort((a, b) => a.cells - b.cells || a.id - b.id);
}

const airlocksFor = (station: Station, job: Pick<Job, "moduleId" | "mount">) =>
  airlocksNear(station, worksiteOf(station, job.moduleId, job.mount?.kind === "hardpoint" ? job.mount.index : undefined));

const ticksFrom = (nearest: { cells: number } | undefined) =>
  nearest ? SPACEWALK.baseTicks + SPACEWALK.perCellTicks * nearest.cells : null;

/**
 * How long a spacewalk to this hardpoint takes, in ticks: a base time, plus
 * more for each grid cell between the nearest airlock and the cell it faces.
 * Null if there's no airlock online.
 */
export function spacewalkTicks(station: Station, moduleId: ModuleId, hardpoint: number): number | null {
  return ticksFrom(airlocksNear(station, worksiteOf(station, moduleId, hardpoint))[0]);
}

/** The airlocks spacewalks are going out from now: one per spacewalk crew are working on (#146), from the airlock they use (#220). */
export function activeSpacewalkAirlocks(station: Station): ModuleId[] {
  if (!(station.campaign?.jobs ?? []).some(isSpacewalk)) return [];
  return [...jobAssignments(station).airlocks.values()];
}

/** The jobs crew are working on this tick (#220). */
export function jobsWorked(station: Station): Set<number> {
  if ((station.campaign?.jobs ?? []).length === 0) return new Set();
  return new Set(jobAssignments(station).workers.keys());
}

/** Queues the hook-up spacewalk for a newly docked module (campaign settling does this). */
export function withHookUp(station: Station, moduleId: ModuleId): Station {
  const c = station.campaign;
  if (!c) return station;
  const duration = ticksFrom(airlocksNear(station, worksiteOf(station, moduleId))[0]) ?? SPACEWALK.baseTicks;
  const job: Job = { id: c.nextJobId, kind: "hook-up", moduleId, progress: 0, duration };
  return { ...station, campaign: { ...c, jobs: [...c.jobs, job], nextJobId: c.nextJobId + 1 } };
}

/** Queues unloading a newly docked cargo ship: inside work for one crew member who can reach it (campaign settling does this). */
export function withUnload(station: Station, moduleId: ModuleId, duration: number): Station {
  const c = station.campaign;
  if (!c) return station;
  const job: Job = { id: c.nextJobId, kind: "unload", moduleId, progress: 0, duration };
  return { ...station, campaign: { ...c, jobs: [...c.jobs, job], nextJobId: c.nextJobId + 1 } };
}

/**
 * Who works on what this tick, from the tick's starting state. Jobs go in queue
 * order; each is taken by whoever can reach it first, the fewest connections
 * away through the air network (lowest module id on a tie). Inside work needs
 * one crew member who can reach its module; a spacewalk needs two who can
 * reach an airlock, or waits without holding anyone.
 */
export interface JobAssignments {
  /** Who works each job being worked: the modules its crew come from. */
  workers: Map<number, ModuleId[]>;
  /** Crew on jobs, by module. */
  busy: Record<ModuleId, number>;
  /** Scientists on jobs, by module (#172): none unless roles run. */
  busyScientists: Record<ModuleId, number>;
  /** Jobs with an engineer on them (#172): none unless roles run. */
  engineered: Set<number>;
  /** The airlock each spacewalk being worked goes out from (#220). */
  airlocks: Map<number, ModuleId>;
  /** Jobs with fatigued crew on them (#236): none unless Fatigue runs. The most rested crew in a module take jobs first. */
  fatigued: Set<number>;
}

/** Who works which job, worked out once per station (#228): it's asked for many times a tick. Don't change what it returns. */
export const jobAssignments: (station: Station) => JobAssignments = remembered(assignJobs);

function assignJobs(station: Station): JobAssignments {
  const workers = new Map<number, ModuleId[]>();
  const busy: Record<ModuleId, number> = {};
  const busyScientists: Record<ModuleId, number> = {};
  const engineered = new Set<number>();
  const airlocks = new Map<number, ModuleId>();
  const fatigued = new Set<number>();
  const jobs = station.campaign?.jobs ?? [];
  if (jobs.length === 0) return { workers, busy, busyScientists, engineered, airlocks, fatigued };
  const tiredness = fatigueRuns(station) ? restedFirst(station) : undefined;

  const roles = rolesRun(station);
  // Sheltering crew do no jobs, not even leak work next to their escape vehicle (#315).
  const shelters = new Set((station.campaign?.crossing?.sheltered ?? []).map((g) => g.to));
  const live = station.modules.filter((m) => m.crew > 0 && !isOffline(station, m.id) && !shelters.has(m.id));
  const free = new Map(live.map((m) => [m.id, m.crew]));
  const freeScientists = new Map(live.map((m) => [m.id, roles ? scientistsIn(m) : 0]));
  const neighbours = airNeighbours(station);
  // An engineer if one can be reached, else a scientist (#172): scientists keep to their racks.
  const take = (start: ModuleId, count: number, through = neighbours): { id: ModuleId; scientist: boolean }[] | undefined => {
    const trial = new Map(free);
    const trialScientists = new Map(freeScientists);
    const taken: { id: ModuleId; scientist: boolean }[] = [];
    while (taken.length < count) {
      let scientist = false;
      let from = nearest(start, through, (id) => (trial.get(id) ?? 0) - (trialScientists.get(id) ?? 0) > 0);
      if (from === undefined) {
        scientist = true;
        from = nearest(start, through, (id) => (trialScientists.get(id) ?? 0) > 0);
      }
      if (from === undefined) return undefined;
      trial.set(from, (trial.get(from) ?? 0) - 1);
      if (scientist) trialScientists.set(from, (trialScientists.get(from) ?? 0) - 1);
      taken.push({ id: from, scientist });
    }
    for (const { id, scientist } of taken) {
      free.set(id, (free.get(id) ?? 0) - 1);
      if (scientist) freeScientists.set(id, (freeScientists.get(id) ?? 0) - 1);
    }
    return taken;
  };

  let armFree = true;
  for (const job of jobs) {
    if (!station.modules.some((m) => m.id === job.moduleId) || (isOffline(station, job.moduleId) && !leakWork(job))) continue;
    // The robotic arm takes one job at a time, with no crew.
    if (job.method === "arm") {
      if (armFree) workers.set(job.id, []);
      armFree = false;
      continue;
    }
    let crew: { id: ModuleId; scientist: boolean }[] | undefined;
    if (isSpacewalk(job)) {
      for (const airlock of airlocksFor(station, job)) {
        crew = take(airlock.id, SPACEWALK.crew);
        if (crew) {
          airlocks.set(job.id, airlock.id);
          break;
        }
      }
    } else if (leakWork(job)) {
      // Leak work reaches a module sealed off behind its own hatches: crew go in suited and shut the hatch behind them.
      crew = take(job.moduleId, 1, sealedInto(station, job.moduleId));
    } else {
      crew = take(job.moduleId, 1);
    }
    if (!crew) continue;
    for (const { id, scientist } of crew) {
      busy[id] = (busy[id] ?? 0) + 1;
      if (scientist) busyScientists[id] = (busyScientists[id] ?? 0) + 1;
    }
    if (roles && crew.some((w) => !w.scientist)) engineered.add(job.id);
    if (tiredness && crew.some((w) => tiredness(w.id, w.scientist))) fatigued.add(job.id);
    workers.set(job.id, crew.map((w) => w.id));
  }
  return { workers, busy, busyScientists, engineered, airlocks, fatigued };
}

/**
 * Hands out each module's crew records to its job places, the most rested first
 * (#236), and says whether the one handed out is fatigued. Scientists and other
 * crew are handed out separately once roles run.
 */
function restedFirst(station: Station): (moduleId: ModuleId, scientist: boolean) => boolean {
  const queues = new Map<string, CrewMember[]>();
  for (const p of station.campaign?.members ?? []) {
    const key = `${p.moduleId}:${p.role === "scientist"}`;
    queues.set(key, [...(queues.get(key) ?? []), p]);
  }
  for (const q of queues.values()) q.sort((a, b) => fatigueOrbits(station, a) - fatigueOrbits(station, b) || a.id - b.id);
  return (moduleId, scientist) => {
    const p = queues.get(`${moduleId}:${scientist}`)?.shift();
    return p !== undefined && isFatigued(station, p);
  };
}

/** Air neighbours as if the hatches around one module were open: the way in to work on its leak. */
function sealedInto(station: Station, moduleId: ModuleId): Map<ModuleId, ModuleId[]> {
  if (station.closedHatches.length === 0) return airNeighbours(station);
  const around = new Set(
    connectionsOf(station)
      .filter(({ a, b }) => a.moduleId === moduleId || b.moduleId === moduleId)
      .map(hatchKey),
  );
  const closedHatches = station.closedHatches.filter((k) => !around.has(k));
  return closedHatches.length === station.closedHatches.length ? airNeighbours(station) : airNeighbours({ ...station, closedHatches });
}

/** Each module's neighbours across the air network's connections. */
function airNeighbours(station: Station): Map<ModuleId, ModuleId[]> {
  const neighbours = new Map<ModuleId, ModuleId[]>();
  for (const network of networksOf(station, "air")) {
    const members = new Set(network.moduleIds);
    for (const id of members) neighbours.set(id, []);
    for (const { a, b } of connectionsFor(station, "air")) {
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

/** Scientists in a module free to tend its racks (#172): none unless roles run. They tend its first racks. */
export function scientistsTending(station: Station, module: PlacedModule): number {
  if (!rolesRun(station)) return 0;
  const busy = station.campaign && station.campaign.jobs.length > 0 ? (jobAssignments(station).busyScientists[module.id] ?? 0) : 0;
  return scientistsIn(module) - busy;
}

/** A tick's work on a job (#172): an engineer does upkeep a quarter faster, once roles run; fatigued crew work slower (#236). */
export function workRate(job: Job, assignments: JobAssignments): number {
  if (!assignments.workers.has(job.id)) return 0;
  const rate = assignments.engineered.has(job.id) && isUpkeep(job.kind) ? 1 + CREW_ROLES.engineerJobBoost : 1;
  return assignments.fatigued.has(job.id) ? rate / FATIGUE.jobSlowdown : rate;
}

export function jobReports(station: Station): JobReport[] {
  const assignments = jobAssignments(station);
  const { workers } = assignments;
  // With every hatch open, who would work: a waiting job they'd reach is waiting behind a hatch.
  const open = station.closedHatches.length > 0 ? jobAssignments({ ...station, closedHatches: [] }).workers : workers;
  return (station.campaign?.jobs ?? []).map((job) => {
    const crew = workers.get(job.id);
    const stopped = (isOffline(station, job.moduleId) && !leakWork(job)) || (isSpacewalk(job) && airlocksFor(station, job).length === 0);
    const state = crew ? "working" : stopped ? "paused" : "waiting";
    return { ...job, spacewalk: isSpacewalk(job), state, workersFrom: crew ?? [], behindHatch: state === "waiting" && open.has(job.id), engineerSpeed: assignments.engineered.has(job.id) && isUpkeep(job.kind), fatigued: assignments.fatigued.has(job.id) };
  });
}

const sameMount = (a: MountRef | undefined, b: MountRef | undefined) => a !== undefined && b !== undefined && a.kind === b.kind && a.index === b.index;

/** The mount a job targets, what's on it now, and how long the work takes. */
function mountOf(
  station: Station,
  moduleId: ModuleId,
  mount: MountRef,
  kind: "install" | "removal" | "service" | "repair",
  arm = false,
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
  // The robotic arm needs no airlock (#221): it takes as long as a spacewalk from the nearest, if there's one.
  const duration = spacewalkTicks(station, moduleId, mount.index) ?? (arm ? SPACEWALK.baseTicks : null);
  if (duration === null) return refuse("no-airlock", "Spacewalks start from an airlock, and none is online.");
  if (kind === "install" && !hardpoint.equipment) {
    if (hardpoint.blocked) return refuse("blocked", "That hardpoint is blocked: another module is attached on that face.");
    if (hardpoint.taken) return refuse("blocked", "Other equipment already hangs in the cell that hardpoint faces.");
    if (hardpoint.inEnvelope) return refuse("blocked", SPIN_ENVELOPE_HARDPOINT);
    if (hardpoint.approach) return refuse("in-approach", approachHardpoint(hardpoint.approach));
  }
  return { module, current: hardpoint.equipment, duration };
}

function addJob(station: Station, job: Omit<Job, "id" | "progress">, cargo: NonNullable<Station["campaign"]>["cargo"]): Result {
  const c = station.campaign as NonNullable<Station["campaign"]>;
  if (c.jobs.some((j) => j.moduleId === job.moduleId && sameMount(j.mount, job.mount))) {
    return refuse("slot-taken", `There's already a job queued for that ${job.mount?.kind ?? "module"}.`);
  }
  return {
    ok: true,
    station: { ...station, campaign: { ...c, cargo, jobs: [...c.jobs, { ...job, id: c.nextJobId, progress: 0 }], nextJobId: c.nextJobId + 1 } },
  };
}

/** External work by the robotic arm: no crew, and slower than a spacewalk to the same place. */
function armJob(station: Station, moduleId: ModuleId, mount: MountRef, spacewalk: number): { duration: number } | Result {
  if (mount.kind !== "hardpoint") return refuse("wrong-mount", "The robotic arm works outside, on hardpoints.");
  if (!station.campaign?.developed.includes("robotic-arm")) return refuse("no-arm", "The robotic arm hasn't been developed yet.");
  void moduleId;
  return { duration: spacewalk * ROBOTIC_ARM.slowdown };
}

/** Queues installing a piece of equipment from the hold, reserving it. */
export function queueInstall(
  station: Station,
  moduleId: ModuleId,
  mount: MountRef,
  equipment: EquipmentTypeId,
  method?: "arm",
): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Jobs are part of the campaign. In the sandbox, fit equipment straight away.");
  if (!(equipment in EQUIPMENT_TYPES)) return refuse("not-in-hold", "That isn't equipment the game knows.");
  const type = EQUIPMENT_TYPES[equipment];
  if ((type.mount === "external") !== (mount.kind === "hardpoint")) {
    return refuse("wrong-mount", `A ${type.name.toLowerCase()} goes ${type.mount === "external" ? "on a hardpoint" : "in a slot"}.`);
  }
  const target = mountOf(station, moduleId, mount, "install", method === "arm");
  if ("ok" in target) return target;
  if (target.current) return refuse("slot-full", `That ${mount.kind} is in use. Queue a removal first.`);
  // Two installs can't hang equipment in the same cell (Rule E2a, #213).
  if (mount.kind === "hardpoint" && queuedInstallFacing(station, moduleId, mount.index)) {
    return refuse("blocked", "Another install queued will hang its equipment in the cell that hardpoint faces.");
  }
  // The Deep-space dish (#256): two free hardpoints on a flank face, the other not queued for either.
  if (mount.kind === "hardpoint") {
    const wide = wideMountProblem(station, target.module, mount.index, equipment);
    if (wide) return refuse("blocked", wide);
    const partner = (EQUIPMENT_TYPES[equipment] as EquipmentType).spans === 2 ? spanPartner(target.module, mount.index) : undefined;
    if (partner !== undefined && queuedInstallFacing(station, moduleId, partner)) {
      return refuse("blocked", "Another install queued will hang its equipment where the dish's second hardpoint faces.");
    }
  }
  const held = c.cargo.equipment[equipment] ?? 0;
  if (held < 1) return refuse("not-in-hold", `There's no ${type.name.toLowerCase()} in the cargo hold. Order one on a launch.`);
  const arm = method === "arm" ? armJob(station, moduleId, mount, target.duration) : undefined;
  if (arm && "ok" in arm) return arm;
  // The least worn piece of its type goes up (#230).
  const taken = takePiece(c.cargo, equipment, "least");
  return addJob(
    station,
    { kind: "install", moduleId, mount, equipment, duration: arm?.duration ?? target.duration, ...(arm ? { method: "arm" as const } : {}), ...(taken.wear > 0 ? { wear: taken.wear } : {}) },
    taken.cargo,
  );
}

/** Whether an install already queued hangs its equipment in the cell this hardpoint faces. */
function queuedInstallFacing(station: Station, moduleId: ModuleId, index: number): boolean {
  const module = station.modules.find((m) => m.id === moduleId);
  const f = module && hardpointFacing(module, index);
  if (!f) return false;
  return (station.campaign?.jobs ?? []).some((j) => {
    if (j.kind !== "install" || j.mount?.kind !== "hardpoint") return false;
    const other = station.modules.find((m) => m.id === j.moduleId);
    const g = other && hardpointFacing(other, j.mount.index);
    return g !== undefined && g.x === f.x && g.y === f.y;
  });
}

/** Queues taking a piece of equipment out, back to the hold. */
export function queueRemoval(station: Station, moduleId: ModuleId, mount: MountRef, method?: "arm"): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Jobs are part of the campaign. In the sandbox, remove equipment straight away.");
  const target = mountOf(station, moduleId, mount, "removal", method === "arm");
  if ("ok" in target) return target;
  if (!target.current) return refuse("slot-empty", `That ${mount.kind} is empty.`);
  if ((EQUIPMENT_TYPES[target.current] as EquipmentType).builtIn) return refuse("built-in", `The ${equipmentName(target.current)} are built in: they can't be taken out.`);
  // The Long run (#174) can't be stopped once started, so its rack stays until it's done (#220).
  const longRun = c.contracts.some(
    (r) => r.contract.experiment?.longRun && r.experiment?.rack?.moduleId === moduleId && mount.kind === "slot" && r.experiment.rack.slot === mount.index && r.experiment.runTicks > 0,
  );
  if (longRun) return refuse("long-run", "That rack is running the Long run, which can't be stopped once it has started.");
  const arm = method === "arm" ? armJob(station, moduleId, mount, target.duration) : undefined;
  if (arm && "ok" in arm) return arm;
  return addJob(
    station,
    { kind: "removal", moduleId, mount, equipment: target.current, duration: arm?.duration ?? target.duration, ...(arm ? { method: "arm" as const } : {}) },
    c.cargo,
  );
}

/** Queues a search of a module for a hidden leak (#156): it confirms one there, or rules the module out. */
export function queueFindLeak(station: Station, moduleId: ModuleId): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Jobs are part of the campaign.");
  const module = station.modules.find((m) => m.id === moduleId);
  if (!module) return refuse("no-such-module", "There's no such module.");
  if (!MODULE_TYPES[module.type].pressurised) return refuse("wrong-mount", "Leaks are in pressurised modules: there's no air to lose here.");
  if (c.jobs.some((j) => j.moduleId === moduleId && j.kind === "find-leak")) return refuse("slot-taken", "Crew are already searching it.");
  if (station.leaks.some((l) => l.moduleId === moduleId && l.found)) return refuse("slot-taken", "The leak there is already found: patch it.");
  return addJob(station, { kind: "find-leak", moduleId, duration: JOB_TICKS["find-leak"] }, c.cargo);
}

/** The size of leak a patch job was paid for, from the spare parts it took. */
const patchedSize = (job: Pick<Job, "spares">): "small" | "large" => ((job.spares ?? 0) >= PATCH_SPARES.large ? "large" : "small");

/** The largest found leak in a module: a patch is paid for its size (#219). */
export function foundLeakIn(station: Station, moduleId: ModuleId) {
  const found = station.leaks.filter((l) => l.moduleId === moduleId && l.found);
  return found.find((l) => l.size === "large") ?? found[0];
}

/** Queues patching a found leak (#156), taking its Spare parts from the hold now. */
export function queuePatch(station: Station, moduleId: ModuleId): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Jobs are part of the campaign.");
  const leak = foundLeakIn(station, moduleId);
  if (!leak) return refuse("no-leak", station.leaks.some((l) => l.moduleId === moduleId) ? "Find the leak first." : "There's no leak found there.");
  if (c.jobs.some((j) => j.moduleId === moduleId && j.kind === "patch")) return refuse("slot-taken", "A patch is already queued there.");
  const needed = PATCH_SPARES[leak.size];
  const held = c.cargo.spares ?? 0;
  if (held < needed) return refuse("no-spares", `Patching a ${leak.size} leak takes ${needed} kg of spare parts, and the hold has ${Math.floor(held)} kg. Order more on a launch.`);
  return addJob(station, { kind: "patch", moduleId, duration: JOB_TICKS.patch, spares: needed }, { ...c.cargo, spares: held - needed });
}

/**
 * Queues repairing damaged equipment (#158, #164), taking its Spare parts from
 * the hold now: a spacewalk for external equipment, inside work for internal.
 * A hardpoint's index alone stands for that hardpoint.
 */
export function queueRepair(station: Station, moduleId: ModuleId, at: MountRef | number): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Jobs are part of the campaign.");
  const mount: MountRef = typeof at === "number" ? { kind: "hardpoint", index: at } : at;
  const target = mountOf(station, moduleId, mount, "repair");
  if ("ok" in target) return target;
  if (!target.current || !isDamaged(station, moduleId, mount.index, mount.kind)) return refuse("not-damaged", "Nothing there is damaged.");
  const needed = REPAIR_SPARES[target.current] ?? 0;
  const held = c.cargo.spares ?? 0;
  const name = equipmentName(target.current);
  if (held < needed) return refuse("no-spares", `Repairing the ${name} takes ${needed} kg of spare parts, and the hold has ${Math.floor(held)} kg. Order more on a launch.`);
  return addJob(
    station,
    { kind: "repair", moduleId, mount, equipment: target.current, duration: target.duration, spares: needed },
    { ...c.cargo, spares: held - needed },
  );
}

/**
 * Queues servicing a worn piece of equipment (#164), taking its Spare parts
 * from the hold now: it clears the piece's Wear. A spacewalk for external
 * equipment, inside work for internal.
 */
export function queueService(station: Station, moduleId: ModuleId, mount: MountRef): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Jobs are part of the campaign.");
  const target = mountOf(station, moduleId, mount, "service");
  if ("ok" in target) return target;
  if (!target.current) return refuse("slot-empty", `That ${mount.kind} is empty.`);
  const name = equipmentName(target.current);
  if (isDamaged(station, moduleId, mount.index, mount.kind)) return refuse("not-worn", `The ${name} is damaged: repair it instead.`);
  if ((station.wear[mountKey(moduleId, mount)] ?? 0) <= 0) return refuse("not-worn", `The ${name} has no wear to service.`);
  const held = c.cargo.spares ?? 0;
  if (held < SERVICE_SPARES) return refuse("no-spares", `Servicing the ${name} takes ${SERVICE_SPARES} kg of spare parts, and the hold has ${Math.floor(held)} kg. Order more on a launch.`);
  return addJob(
    station,
    { kind: "service", moduleId, mount, equipment: target.current, duration: target.duration, spares: SERVICE_SPARES },
    { ...c.cargo, spares: held - SERVICE_SPARES },
  );
}

/**
 * Queues servicing a worn piece in the hold (#230): the most worn of its type, inside work for one crew member
 * in the pressurised module with the most crew, for the usual spare parts. The piece is out of the hold
 * while it's worked on, and comes back as good as new.
 */
export function queueHeldService(station: Station, equipment: EquipmentTypeId): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Jobs are part of the campaign.");
  const name = equipmentName(equipment);
  const worst = heldPieces(c.cargo, equipment).at(-1) ?? 0;
  if (worst <= 0) return refuse("not-worn", `There's no worn ${name} in the hold to service.`);
  const held = c.cargo.spares ?? 0;
  if (held < SERVICE_SPARES) return refuse("no-spares", `Servicing the ${name} takes ${SERVICE_SPARES} kg of spare parts, and the hold has ${Math.floor(held)} kg. Order more on a launch.`);
  const where = workRoom(station);
  if (!where) return refuse("no-such-module", "There's nowhere aboard for crew to work on it.");
  const taken = takePiece(c.cargo, equipment, "most");
  return addJob(station, { kind: "service", moduleId: where.id, equipment, duration: JOB_TICKS.service, spares: SERVICE_SPARES, wear: taken.wear }, { ...taken.cargo, spares: held - SERVICE_SPARES });
}

/** Where crew do work that isn't on a module's own equipment: the station's own pressurised module with the most crew, never a spacecraft, which could leave with it (#221). */
function workRoom(station: Station) {
  return station.modules
    .filter((m) => MODULE_TYPES[m.type].pressurised && !isSpacecraft(m.type) && !m.attachment && !isOffline(station, m.id) && MODULE_TYPES[m.type].maxCrew > 0)
    .sort((a, b) => b.crew - a.crew || a.id - b.id)[0];
}

/** Queues fighting a fire (#165): quick inside work, taking 1 extinguisher for a small fire, 2 for a large one, from the hold now. */
export function queueFightFire(station: Station, moduleId: ModuleId): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Jobs are part of the campaign.");
  const fire = station.fires.find((f) => f.moduleId === moduleId);
  if (!fire) return refuse("no-fire", "There's no fire there.");
  if (c.jobs.some((j) => j.moduleId === moduleId && j.kind === "fight-fire")) return refuse("slot-taken", "Crew are already on their way to fight it.");
  const needed = FIRE.extinguishers[fire.size];
  const held = c.cargo.extinguishers ?? 0;
  if (held < needed) {
    return refuse("no-extinguishers", `Fighting a ${fire.size} fire takes ${needed} ${needed === 1 ? "extinguisher" : "extinguishers"}, and the hold has ${held}. Seal it off, or order more on a launch.`);
  }
  return addJob(station, { kind: "fight-fire", moduleId, duration: JOB_TICKS["fight-fire"], extinguishers: needed }, { ...c.cargo, extinguishers: held - needed });
}

/** Queues refitting a burnt-out module (#166): a long inside job, taking its Spare parts from the hold now. */
export function queueRefit(station: Station, moduleId: ModuleId): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Jobs are part of the campaign.");
  if (!station.burntOut.includes(moduleId)) return refuse("not-burnt-out", "That module isn't burnt out.");
  if (station.fires.some((f) => f.moduleId === moduleId)) return refuse("not-burnt-out", "It's still burning: put the fire out first.");
  if (c.jobs.some((j) => j.moduleId === moduleId && j.kind === "refit")) return refuse("slot-taken", "A refit is already queued there.");
  const held = c.cargo.spares ?? 0;
  if (held < REFIT_SPARES) return refuse("no-spares", `A refit takes ${REFIT_SPARES} kg of spare parts, and the hold has ${Math.floor(held)} kg. Order more on a launch.`);
  return addJob(station, { kind: "refit", moduleId, duration: JOB_TICKS.refit, spares: REFIT_SPARES }, { ...c.cargo, spares: held - REFIT_SPARES });
}

/**
 * Queues an Independent review (#201): while a bloc is under Scrutiny and the
 * station runs one of its contracts, one crew member spends some orbits on it
 * in the pressurised module with the most crew, and its fee is paid now. Once
 * done, the bloc's contracts cost no interest for the rest of the spell.
 */
export function queueReview(station: Station): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Jobs are part of the campaign.");
  const s = c.world?.scrutiny;
  if (!s) return refuse("no-scrutiny", "No bloc is under scrutiny.");
  if (s.reviewed) return refuse("no-scrutiny", "An independent review has already cleared the station's name for this scrutiny.");
  if (c.jobs.some((j) => j.kind === "review")) return refuse("slot-taken", "An independent review is already under way.");
  if (!c.contracts.some((r) => blocOf(c, r.contract.sponsor) === s.bloc)) return refuse("no-scrutiny", "The station runs none of the bloc's contracts: there's nothing to review.");
  const fee = WORLD.scrutiny.reviewMoney;
  if (c.money < fee) return refuse("no-money", `An independent review costs $${fee}M, and the station has $${c.money.toFixed(1)}M.`);
  const where = workRoom(station);
  if (!where) return refuse("no-such-module", "There's nowhere aboard for crew to work on it.");
  const paid = { ...station, campaign: moneyMoved(c, { source: "reviews", amount: -fee }) };
  return addJob(paid, { kind: "review", moduleId: where.id, duration: JOB_TICKS.review, money: fee }, c.cargo);
}

/**
 * Queues making an extinguisher in a Workshop (#239): inside work there, taking
 * its Spare parts from the hold now and putting an Extinguisher in it when done.
 */
export function queueMakeExtinguisher(station: Station, moduleId: ModuleId): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Jobs are part of the campaign.");
  const m = station.modules.find((x) => x.id === moduleId);
  if (!m || !isWorkshop(m)) return refuse("no-such-module", "Extinguishers are made in a Workshop.");
  if (m.attachment) return refuse("hook-up-needed", "The Workshop needs its hook-up first.");
  const held = c.cargo.spares ?? 0;
  const needed = WORKSHOP.extinguisherSpares;
  if (held < needed) return refuse("no-spares", `An extinguisher takes ${needed} kg of spare parts, and the hold has ${Math.floor(held)} kg.`);
  return addJob(station, { kind: "make-extinguisher", moduleId, duration: JOB_TICKS["make-extinguisher"], spares: needed }, { ...c.cargo, spares: held - needed });
}

/** Drops the jobs on a module that's leaving, giving back what they took: parts, spares, extinguishers and fees (#221). */
export function dropJobsOn(c: NonNullable<Station["campaign"]>, moduleId: ModuleId): NonNullable<Station["campaign"]> {
  const dropped = c.jobs.filter((j) => j.moduleId === moduleId);
  if (dropped.length === 0) return c;
  // Pieces taken from the hold go back with their wear (#230).
  const hold = dropped.reduce((h, j) => (tookPiece(j) && j.equipment ? putPiece(h, j.equipment, j.wear ?? 0) : h), c.cargo);
  const sum = (f: (j: Job) => number | undefined) => dropped.reduce((t, j) => t + (f(j) ?? 0), 0);
  const spares = (c.cargo.spares ?? 0) + sum((j) => j.spares);
  const extinguishers = (c.cargo.extinguishers ?? 0) + sum((j) => j.extinguishers);
  const money = sum((j) => j.money);
  const back = money > 0 ? moneyMoved(c, { source: "reviews", amount: money }) : c;
  return {
    ...back,
    jobs: c.jobs.filter((j) => j.moduleId !== moduleId),
    cargo: { ...hold, ...(spares > 0 ? { spares } : {}), ...(extinguishers > 0 ? { extinguishers } : {}) },
  };
}

export function cancelJob(station: Station, jobId: number): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Jobs are part of the campaign.");
  const job = c.jobs.find((j) => j.id === jobId);
  if (!job) return refuse("no-such-job", "There's no such job.");
  if (job.kind === "hook-up") return refuse("hook-up-needed", "A docked module needs its hook-up to work. Move the job later in the queue instead.");
  if (job.kind === "unload") return refuse("unload-needed", "The cargo ship can't leave until it's unloaded. Move the job later in the queue instead.");
  // A piece taken from the hold goes back with its wear (#230).
  const hold = tookPiece(job) && job.equipment ? putPiece(c.cargo, job.equipment, job.wear ?? 0) : c.cargo;
  // A patch gives back the spares it took (#156); fighting a fire, its extinguishers (#165).
  const spares = (c.cargo.spares ?? 0) + (job.spares ?? 0);
  const extinguishers = (c.cargo.extinguishers ?? 0) + (job.extinguishers ?? 0);
  // A review gives back its fee (#201).
  const refunded = job.money ? moneyMoved(c, { source: "reviews", amount: job.money }) : c;
  return {
    ok: true,
    station: {
      ...station,
      campaign: { ...refunded, cargo: { ...hold, ...(spares > 0 ? { spares } : {}), ...(extinguishers > 0 ? { extinguishers } : {}) }, jobs: c.jobs.filter((j) => j !== job) },
    },
  };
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
 * their equipment; finished removals return it to the hold; a finished unload
 * moves a cargo ship's equipment to the hold, and the ship leaves shortly.
 */
export function stepJobs(before: Station, after: Station): Station {
  const c = after.campaign;
  if (!c || c.jobs.length === 0) return after;
  const assignments = jobAssignments(before);
  let modules = after.modules;
  /** The hold's equipment, each piece with its wear (#230). */
  let hold: Pick<CargoHold, "equipment" | "worn"> = { equipment: c.cargo.equipment, ...(c.cargo.worn ? { worn: c.cargo.worn } : {}) };
  const put = (id: EquipmentTypeId, wear = 0) => {
    hold = putPiece(hold, id, wear);
  };
  const jobs: Job[] = [];
  let installs = c.record.installs;
  let deliveries = c.deliveries;
  const news = [...c.news];
  let leaks = after.leaks;
  let damaged = after.damaged;
  let wear = after.wear;
  let serviced = c.failures?.serviced ?? 0;
  let firesOut = c.failures?.firesOut ?? 0;
  let reviewed = false;
  let fires = after.fires;
  let burntOut = after.burntOut;
  let offline = after.offline;
  const forget = (key: string) => {
    if (key in wear) {
      const { [key]: _gone, ...rest } = wear;
      wear = rest;
    }
  };
  const nameOf = (id: ModuleId) => MODULE_TYPES[after.modules.find((m) => m.id === id)?.type ?? "core-node"].name.toLowerCase();
  let extinguishers = c.cargo.extinguishers ?? 0;
  let spares = c.cargo.spares ?? 0;
  let refunded = 0;
  /** What a job took, back: its parts, spares, extinguishers and fee (#221). */
  const giveBack = (job: Job) => {
    if (tookPiece(job) && job.equipment) put(job.equipment, job.wear ?? 0);
    spares += job.spares ?? 0;
    extinguishers += job.extinguishers ?? 0;
    refunded += job.money ?? 0;
  };
  for (const job of c.jobs) {
    // A job whose module has gone, as a spacecraft leaves, gives back what it took (#221).
    if (!after.modules.some((m) => m.id === job.moduleId)) {
      giveBack(job);
      continue;
    }
    // A Service on a piece that has failed since is called off, its spares back: it needs a Repair now (#221).
    if (job.kind === "service" && job.mount && (damaged.includes(mountKey(job.moduleId, job.mount)) || burntOut.includes(job.moduleId))) {
      giveBack(job);
      news.push({ tick: after.tick, text: `The ${job.equipment ? equipmentName(job.equipment) : "equipment"} on the ${nameOf(job.moduleId)} failed before its service: the service is called off and its spare parts are back in the hold.`, change: 0 });
      continue;
    }
    // A fire that has gone out, or burnt out, before crew reached it: they stand down and the extinguishers go
    // back to the hold (#214).
    if (job.kind === "fight-fire" && !fires.some((f) => f.moduleId === job.moduleId)) {
      extinguishers += job.extinguishers ?? 0;
      news.push({ tick: after.tick, text: `The fire in the ${nameOf(job.moduleId)} is out before crew reached it: the extinguishers are back in the hold.`, change: 0 });
      continue;
    }
    const progress = job.progress + workRate(job, assignments);
    if (progress < job.duration) {
      jobs.push({ ...job, progress });
      continue;
    }
    if (job.kind === "find-leak") {
      // Found, or ruled out (#156).
      const here = leaks.some((l) => l.moduleId === job.moduleId);
      leaks = leaks.map((l) => (l.moduleId === job.moduleId ? { ...l, found: true } : l));
      news.push({ tick: after.tick, text: here ? `Crew have found the leak in the ${nameOf(job.moduleId)}. Patch it with spare parts.` : `No leak in the ${nameOf(job.moduleId)}: crew have ruled it out.`, change: 0 });
      continue;
    }
    if (job.kind === "patch") {
      // The leak it was paid for (#219): one of that size, or, if that's gone, any found leak it covers.
      const size = patchedSize(job);
      const here = leaks.filter((l) => l.moduleId === job.moduleId && l.found);
      const leak = here.find((l) => l.size === size) ?? (size === "large" ? here[0] : undefined);
      if (!leak) {
        // Paid for a small leak, and only a large one is left there: the spare parts go back to the hold.
        spares += job.spares ?? 0;
        news.push({ tick: after.tick, text: `The patch was for a small leak, and the leak in the ${nameOf(job.moduleId)} is large: its spare parts are back in the hold. Patch it again.`, change: 0 });
        continue;
      }
      leaks = leaks.filter((l) => l !== leak);
      news.push({ tick: after.tick, text: `The leak in the ${nameOf(job.moduleId)} is patched. Its air is coming back up.`, change: 0 });
      continue;
    }
    if (job.kind === "repair") {
      // Repaired (#158): it works again, as good as new (#164).
      const key = mountKey(job.moduleId, job.mount ?? { kind: "hardpoint", index: -1 });
      damaged = damaged.filter((k) => k !== key);
      forget(key);
      news.push({ tick: after.tick, text: `The ${job.equipment ? equipmentName(job.equipment) : "equipment"} ${job.mount?.kind === "slot" ? "in" : "on"} the ${nameOf(job.moduleId)} is repaired and working again.`, change: 0 });
      continue;
    }
    if (job.kind === "fight-fire") {
      // Out (#165), or, if it grew large before crew got there with only one extinguisher, knocked back to small.
      const fire = fires.find((f) => f.moduleId === job.moduleId);
      if (fire && fire.size === "large" && (job.extinguishers ?? 0) < FIRE.extinguishers.large) {
        fires = fires.map((f) => (f === fire ? { ...f, size: "small" as const, since: after.tick } : f));
        news.push({ tick: after.tick, text: `The fire in the ${nameOf(job.moduleId)} grew before crew reached it: one extinguisher knocked it back to small. Fight it again.`, change: 0 });
      } else if (fire) {
        fires = fires.filter((f) => f !== fire);
        firesOut += 1;
        news.push({ tick: after.tick, text: `Crew have put out the fire in the ${nameOf(job.moduleId)}. The scrubber will clear the smoke.`, change: 0 });
      }
      continue;
    }
    if (job.kind === "refit") {
      // Refitted (#166): back online, everything inside repaired and as good as new.
      burntOut = burntOut.filter((id) => id !== job.moduleId);
      offline = offline.filter((id) => id !== job.moduleId);
      const inside = (k: string) => k.startsWith(`${job.moduleId}:s`);
      damaged = damaged.filter((k) => !inside(k));
      wear = Object.fromEntries(Object.entries(wear).filter(([k]) => !inside(k)));
      news.push({ tick: after.tick, text: `The ${nameOf(job.moduleId)} is refitted and back online, everything inside it repaired.`, change: 0 });
      continue;
    }
    if (job.kind === "review") {
      // Reviewed (#201): the station's name is cleared for the rest of the spell.
      reviewed = true;
      news.push({ tick: after.tick, text: "The independent review clears the station's name: its work for the bloc under scrutiny costs no more interest while it lasts.", change: 0 });
      continue;
    }
    if (job.kind === "make-extinguisher") {
      // Made (#239): one more in the hold.
      extinguishers += 1;
      news.push({ tick: after.tick, text: "The Workshop has made an extinguisher: it's in the hold.", change: 0 });
      continue;
    }
    if (job.kind === "service" && !job.mount) {
      // Serviced in the hold (#230): back in it as good as new.
      if (job.equipment) put(job.equipment, 0);
      serviced += 1;
      news.push({ tick: after.tick, text: `The ${job.equipment ? equipmentName(job.equipment) : "equipment"} in the hold is serviced: as good as new.`, change: 0 });
      continue;
    }
    if (job.kind === "service") {
      // Serviced (#164): its wear is cleared.
      forget(mountKey(job.moduleId, job.mount ?? { kind: "hardpoint", index: -1 }));
      serviced += 1;
      news.push({ tick: after.tick, text: `The ${job.equipment ? equipmentName(job.equipment) : "equipment"} ${job.mount?.kind === "slot" ? "in" : "on"} the ${nameOf(job.moduleId)} is serviced: as good as new.`, change: 0 });
      continue;
    }
    if (job.kind === "unload") {
      const delivery = deliveries.find((d) => d.moduleId === job.moduleId);
      for (const [id, n] of Object.entries(delivery?.cargo.equipment ?? {}) as [EquipmentTypeId, number][]) for (let i = 0; i < n; i++) put(id);
      deliveries = deliveries.map((d) =>
        d === delivery ? { ...d, cargo: { ...d.cargo, equipment: {} }, leavesAt: after.tick + CARGO_SHIP.leaveTicks } : d,
      );
      news.push({ tick: after.tick, text: "The cargo ship is unloaded: its equipment is in the hold. It will leave shortly.", change: 0 });
      continue;
    }
    const mount = job.mount;
    // The layout may have changed since it was queued: equipment can't go on a blocked hardpoint or into a
    // taken cell (Rule E2a, #213), so it goes back to the hold. Not for an approach (#298): one can't be put over a
    // queued install, so an install facing into one was queued in an older save, and goes ahead.
    if (job.kind === "install" && mount?.kind === "hardpoint" && job.equipment) {
      const module = modules.find((m) => m.id === job.moduleId);
      const h = module && hardpointsOf({ ...after, modules }, module)[mount.index];
      if (!h || h.blocked || h.taken || h.inEnvelope || wideMountProblem({ ...after, modules }, module, mount.index, job.equipment)) {
        put(job.equipment, job.wear ?? 0);
        news.push({ tick: after.tick, text: `The ${EQUIPMENT_TYPES[job.equipment].name.toLowerCase()} couldn't be fitted on the ${nameOf(job.moduleId)}: something now uses that space. It's back in the hold.`, change: 0 });
        continue;
      }
    }
    if (job.kind === "install") {
      installs += 1;
      // Fitted with the wear it had in the hold (#230).
      if (mount && (job.wear ?? 0) > 0) wear = { ...wear, [mountKey(job.moduleId, mount)]: job.wear ?? 0 };
    }
    const fitted = job.kind === "install" ? (job.equipment ?? null) : null;
    modules = modules.map((m) => {
      if (m.id !== job.moduleId) return m;
      if (job.kind === "hook-up" || !mount) {
        const { attachment: _done, ...joined } = m;
        return joined;
      }
      if (mount.kind === "slot") return { ...m, slots: m.slots.map((e, i) => (i === mount.index ? fitted : e)) };
      return { ...m, hardpoints: m.hardpoints.map((e, i) => (i === mount.index ? fitted : e)) };
    });
    // Damaged equipment taken off is scrapped, not kept (#158): repairing it is the way to keep it.
    const scrapped = job.kind === "removal" && mount !== undefined && damaged.includes(mountKey(job.moduleId, mount));
    if (scrapped && mount) {
      damaged = damaged.filter((k) => k !== mountKey(job.moduleId, mount));
      news.push({ tick: after.tick, text: `The damaged ${job.equipment ? EQUIPMENT_TYPES[job.equipment].name.toLowerCase() : "equipment"} is off the ${nameOf(job.moduleId)}, and scrapped.`, change: 0 });
    } else if (job.kind === "removal" && job.equipment && mount) {
      // Into the hold with its wear (#230).
      const key = mountKey(job.moduleId, mount);
      put(job.equipment, wear[key] ?? 0);
      forget(key);
    }
  }
  return {
    ...after,
    modules,
    leaks,
    damaged,
    wear,
    fires,
    burntOut,
    offline,
    campaign: {
      ...(refunded > 0 ? moneyMoved(c, { source: "reviews", amount: refunded }) : c),
      jobs,
      deliveries,
      news,
      cargo: { ...withoutWorn(c.cargo), ...hold, ...(extinguishers > 0 ? { extinguishers } : {}), ...(spares !== (c.cargo.spares ?? 0) ? { spares } : {}) },
      record: { ...c.record, installs },
      ...(c.failures ? { failures: { ...c.failures, serviced, firesOut } } : {}),
      ...(reviewed && c.world?.scrutiny ? { world: { ...c.world, scrutiny: { ...c.world.scrutiny, reviewed: true as const } } } : {}),
    },
  };
}
