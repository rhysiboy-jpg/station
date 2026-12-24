// Finishing jobs: what a tick of work does to the station once a job is done,
// one function for each kind of job. The queue itself, and who works on what,
// is in jobs.ts.
import type { CampaignState } from "./campaign";
import { CARGO_SHIP, type EquipmentTypeId, FIRE, MODULE_TYPES } from "./content";
import { equipmentName, hardpointsOf, mountKey, type MountRef, wideMountProblem } from "./equipment";
import { putPiece } from "./hold";
import { givenBack, jobAssignments, type Job, type JobKind, patchedSize, workRate } from "./jobs";
import { moneyMoved } from "./money";
import { addTexts } from "./news";
import type { ModuleId, Station } from "./station";

/** The station and campaign as a tick's jobs finish, each changed in turn; `news` is what to say about it. */
interface Work {
  station: Station;
  campaign: CampaignState;
  news: string[];
  /** $M given back so far. */
  refunded: number;
}

const nameOf = (w: Work, id: ModuleId) => MODULE_TYPES[w.station.modules.find((m) => m.id === id)?.type ?? "core-node"].name.toLowerCase();
const pieceOf = (job: Job) => (job.equipment ? equipmentName(job.equipment) : "equipment");
/** "in the lab", "on the truss segment": where a fitted piece is. */
const placeOf = (w: Work, job: Job) => `${job.mount?.kind === "slot" ? "in" : "on"} the ${nameOf(w, job.moduleId)}`;
const keyOf = (job: Job) => mountKey(job.moduleId, job.mount ?? { kind: "hardpoint", index: -1 });

const put = (w: Work, id: EquipmentTypeId, wear = 0) => {
  w.campaign = { ...w.campaign, cargo: putPiece(w.campaign.cargo, id, wear) };
};
/** Gives back what a job took: its parts, spares, extinguishers and fee (#221). */
const giveBack = (w: Work, job: Job) => {
  const back = givenBack(w.campaign.cargo, [job]);
  w.campaign = { ...w.campaign, cargo: back.cargo };
  w.refunded += back.money;
};
/** A piece as good as new, or gone: its wear is forgotten. */
const forgetWear = (w: Work, key: string) => {
  if (!(key in w.station.wear)) return;
  const { [key]: _gone, ...wear } = w.station.wear;
  w.station = { ...w.station, wear };
};
const forgetDamage = (w: Work, key: string) => {
  w.station = { ...w.station, damaged: w.station.damaged.filter((k) => k !== key) };
};
const countServiced = (w: Work) => {
  const f = w.campaign.failures;
  if (f) w.campaign = { ...w.campaign, failures: { ...f, serviced: f.serviced + 1 } };
};

/** Whether a job can't go on: what it took is given back, with news where it needs explaining. */
function calledOff(w: Work, job: Job): boolean {
  const { modules, damaged, burntOut, fires } = w.station;
  // A job whose module has gone, as a spacecraft leaves (#221).
  if (!modules.some((m) => m.id === job.moduleId)) {
    giveBack(w, job);
    return true;
  }
  // A Service on a piece that has failed since: it needs a Repair now (#221).
  if (job.kind === "service" && job.mount && (damaged.includes(keyOf(job)) || burntOut.includes(job.moduleId))) {
    giveBack(w, job);
    w.news.push(`The ${pieceOf(job)} on the ${nameOf(w, job.moduleId)} failed before its service: the service is called off and its spare parts are back in the hold.`);
    return true;
  }
  // A fire that has gone out, or burnt out, before crew reached it: they stand down (#214).
  if (job.kind === "fight-fire" && !fires.some((f) => f.moduleId === job.moduleId)) {
    giveBack(w, job);
    w.news.push(`The fire in the ${nameOf(w, job.moduleId)} is out before crew reached it: the extinguishers are back in the hold.`);
    return true;
  }
  return false;
}

/** Found, or ruled out (#156). */
function leakFound(w: Work, job: Job): void {
  const { leaks } = w.station;
  const here = leaks.some((l) => l.moduleId === job.moduleId);
  w.station = { ...w.station, leaks: leaks.map((l) => (l.moduleId === job.moduleId ? { ...l, found: true } : l)) };
  w.news.push(here ? `Crew have found the leak in the ${nameOf(w, job.moduleId)}. Patch it with spare parts.` : `No leak in the ${nameOf(w, job.moduleId)}: crew have ruled it out.`);
}

/** The leak it was paid for (#219): one of that size, or, if that's gone, any found leak it covers. */
function patched(w: Work, job: Job): void {
  const size = patchedSize(job);
  const here = w.station.leaks.filter((l) => l.moduleId === job.moduleId && l.found);
  const leak = here.find((l) => l.size === size) ?? (size === "large" ? here[0] : undefined);
  if (!leak) {
    // Paid for a small leak, and only a large one is left there.
    giveBack(w, job);
    w.news.push(`The patch was for a small leak, and the leak in the ${nameOf(w, job.moduleId)} is large: its spare parts are back in the hold. Patch it again.`);
    return;
  }
  w.station = { ...w.station, leaks: w.station.leaks.filter((l) => l !== leak) };
  w.news.push(`The leak in the ${nameOf(w, job.moduleId)} is patched. Its air is coming back up.`);
}

/** It works again (#158), as good as new (#164). */
function repaired(w: Work, job: Job): void {
  forgetDamage(w, keyOf(job));
  forgetWear(w, keyOf(job));
  w.news.push(`The ${pieceOf(job)} ${placeOf(w, job)} is repaired and working again.`);
}

/** Out (#165), or, if it grew large before crew got there with only one extinguisher, knocked back to small. */
function fireFought(w: Work, job: Job): void {
  const { fires, tick } = w.station;
  const fire = fires.find((f) => f.moduleId === job.moduleId);
  if (!fire) return;
  if (fire.size === "large" && (job.extinguishers ?? 0) < FIRE.extinguishers.large) {
    w.station = { ...w.station, fires: fires.map((f) => (f === fire ? { ...f, size: "small" as const, since: tick } : f)) };
    w.news.push(`The fire in the ${nameOf(w, job.moduleId)} grew before crew reached it: one extinguisher knocked it back to small. Fight it again.`);
    return;
  }
  w.station = { ...w.station, fires: fires.filter((f) => f !== fire) };
  const f = w.campaign.failures;
  if (f) w.campaign = { ...w.campaign, failures: { ...f, firesOut: f.firesOut + 1 } };
  w.news.push(`Crew have put out the fire in the ${nameOf(w, job.moduleId)}. The scrubber will clear the smoke.`);
}

/** Back online (#166), everything inside repaired and as good as new. */
function refitted(w: Work, job: Job): void {
  const { burntOut, offline, damaged, wear } = w.station;
  const inside = (k: string) => k.startsWith(`${job.moduleId}:s`);
  w.station = {
    ...w.station,
    burntOut: burntOut.filter((id) => id !== job.moduleId),
    offline: offline.filter((id) => id !== job.moduleId),
    damaged: damaged.filter((k) => !inside(k)),
    wear: Object.fromEntries(Object.entries(wear).filter(([k]) => !inside(k))),
  };
  w.news.push(`The ${nameOf(w, job.moduleId)} is refitted and back online, everything inside it repaired.`);
}

/** The station's name is cleared for the rest of the spell (#201). */
function reviewed(w: Work): void {
  const { world } = w.campaign;
  if (world?.scrutiny) w.campaign = { ...w.campaign, world: { ...world, scrutiny: { ...world.scrutiny, reviewed: true } } };
  w.news.push("The independent review clears the station's name: its work for the bloc under scrutiny costs no more interest while it lasts.");
}

/** One more extinguisher in the hold (#239). */
function extinguisherMade(w: Work): void {
  const { cargo } = w.campaign;
  w.campaign = { ...w.campaign, cargo: { ...cargo, extinguishers: (cargo.extinguishers ?? 0) + 1 } };
  w.news.push("The Workshop has made an extinguisher: it's in the hold.");
}

/** Its wear is cleared (#164): where it's fitted, or in the hold (#230). */
function serviced(w: Work, job: Job): void {
  if (job.mount) forgetWear(w, keyOf(job));
  else if (job.equipment) put(w, job.equipment);
  countServiced(w);
  w.news.push(`The ${pieceOf(job)} ${job.mount ? placeOf(w, job) : "in the hold"} is serviced: as good as new.`);
}

/** Its equipment is in the hold, and the ship leaves shortly. */
function unloaded(w: Work, job: Job): void {
  const { deliveries } = w.campaign;
  const delivery = deliveries.find((d) => d.moduleId === job.moduleId);
  for (const [id, n] of Object.entries(delivery?.cargo.equipment ?? {}) as [EquipmentTypeId, number][]) for (let i = 0; i < n; i++) put(w, id);
  const leavesAt = w.station.tick + CARGO_SHIP.leaveTicks;
  w.campaign = { ...w.campaign, deliveries: deliveries.map((d) => (d === delivery ? { ...d, cargo: { ...d.cargo, equipment: {} }, leavesAt } : d)) };
  w.news.push("The cargo ship is unloaded: its equipment is in the hold. It will leave shortly.");
}

/** A docked module's hook-up is done: it joins the station. */
function hookedUp(w: Work, job: Job): void {
  w.station = {
    ...w.station,
    modules: w.station.modules.map((m) => {
      if (m.id !== job.moduleId) return m;
      const { attachment: _done, ...joined } = m;
      return joined;
    }),
  };
}

/** Puts a piece in a mount, or empties it. */
function setMount(w: Work, moduleId: ModuleId, mount: MountRef, piece: EquipmentTypeId | null): void {
  const fill = <T>(mounts: (T | EquipmentTypeId | null)[]) => mounts.map((e, i) => (i === mount.index ? piece : e)) as (EquipmentTypeId | null)[];
  w.station = {
    ...w.station,
    modules: w.station.modules.map((m) => (m.id !== moduleId ? m : mount.kind === "slot" ? { ...m, slots: fill(m.slots) } : { ...m, hardpoints: fill(m.hardpoints) })),
  };
}

/**
 * Whether the layout has changed since an install was queued: equipment can't go on a blocked hardpoint or into a
 * taken cell (Rule E2a, #213). Not for an approach (#298): one can't be put over a queued install, so an install
 * facing into one was queued in an older save, and goes ahead.
 */
function noLongerFits(station: Station, job: Job): boolean {
  if (job.mount?.kind !== "hardpoint" || !job.equipment) return false;
  const module = station.modules.find((m) => m.id === job.moduleId);
  const h = module && hardpointsOf(station, module)[job.mount.index];
  return !h || h.blocked || h.taken || h.inEnvelope === true || !!wideMountProblem(station, module, job.mount.index, job.equipment);
}

/** Fitted, with the wear it had in the hold (#230); or back in the hold, if something now uses its space. */
function installed(w: Work, job: Job): void {
  if (noLongerFits(w.station, job)) {
    giveBack(w, job);
    w.news.push(`The ${pieceOf(job)} couldn't be fitted on the ${nameOf(w, job.moduleId)}: something now uses that space. It's back in the hold.`);
    return;
  }
  const { record } = w.campaign;
  w.campaign = { ...w.campaign, record: { ...record, installs: record.installs + 1 } };
  if (!job.mount) return hookedUp(w, job);
  if ((job.wear ?? 0) > 0) w.station = { ...w.station, wear: { ...w.station.wear, [keyOf(job)]: job.wear ?? 0 } };
  setMount(w, job.moduleId, job.mount, job.equipment ?? null);
}

/** Off, and into the hold with its wear (#230). Damaged, it's scrapped (#158): repairing it is the way to keep it. */
function removed(w: Work, job: Job): void {
  if (!job.mount) return hookedUp(w, job);
  const key = keyOf(job);
  setMount(w, job.moduleId, job.mount, null);
  if (w.station.damaged.includes(key)) {
    forgetDamage(w, key);
    w.news.push(`The damaged ${pieceOf(job)} is off the ${nameOf(w, job.moduleId)}, and scrapped.`);
  } else if (job.equipment) {
    put(w, job.equipment, w.station.wear[key] ?? 0);
    forgetWear(w, key);
  }
}

const FINISH: Record<JobKind, (w: Work, job: Job) => void> = {
  "find-leak": leakFound,
  patch: patched,
  repair: repaired,
  "fight-fire": fireFought,
  refit: refitted,
  review: reviewed,
  "make-extinguisher": extinguisherMade,
  service: serviced,
  unload: unloaded,
  "hook-up": hookedUp,
  install: installed,
  removal: removed,
};

/**
 * One tick of work, assigned from the tick's starting state (`before`) and applied to the station after its systems
 * have run.
 */
export function stepJobs(before: Station, after: Station): Station {
  const c = after.campaign;
  if (!c || c.jobs.length === 0) return after;
  const assignments = jobAssignments(before);
  const w: Work = { station: after, campaign: c, news: [], refunded: 0 };
  const jobs: Job[] = [];
  for (const job of c.jobs) {
    if (calledOff(w, job)) continue;
    const progress = job.progress + workRate(job, assignments);
    if (progress < job.duration) jobs.push({ ...job, progress });
    else FINISH[job.kind](w, job);
  }
  const paid = w.refunded > 0 ? moneyMoved(w.campaign, { source: "reviews", amount: w.refunded }) : w.campaign;
  return { ...w.station, campaign: { ...paid, jobs, news: addTexts(c.news, after.tick, ...w.news) } };
}
