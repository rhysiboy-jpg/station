// The Debris crossing (#160): chapter 3's finale. Forecast when the chapter
// opens, it's three passes through a debris cloud, each a quarter orbit of
// strikes. Mission control's news grows more urgent as it nears, and a warning
// before each pass offers Shelter: crew wait in the Escape vehicles, hatches
// shut behind them, safe from being stranded but doing no jobs, and come back
// when the pass ends. Coming through without being Abandoned is the chapter's
// last milestone.
import { CAMPAIGN_ECONOMY, CROSSING, DIFFICULTIES, isSpacecraft, MODULE_TYPES, ORBITS } from "./content";
import { debrisStrike, newDebris } from "./debris";
import { hatchesOf } from "./hatches";
import { failureOf } from "./failure";
import { fireIn } from "./fire";
import { networksOf } from "./networks";
import { leakAlerts, pressureLevel, pressureOf } from "./leaks";
import { nextRandom } from "./random";
import { crewRoomOf, isOffline, type ModuleId, type Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

export interface CrossingState {
  /** The tick the first pass starts. */
  at: number;
  /** Passes finished. */
  passesDone: number;
  /** Passes whose strikes have been scheduled. */
  passesScheduled: number;
  /** Ticks of the strikes still to come in the pass under way. */
  strikes: number[];
  /** Passes whose warning has been given. */
  warned: number;
  /** Mission control's urgent news given so far, by orbits left. */
  told: number[];
  /** Crew sheltering: where each group came from, and the escape vehicle they wait in. */
  sheltered: { from: ModuleId; to: ModuleId; crew: number }[];
  /** Hatches closed behind sheltering crew, opened again when they come back. */
  shelterHatches: string[];
  /** Through the last pass without being abandoned. */
  through?: boolean;
}

const PASS_TICKS = CROSSING.passOrbits * TICKS_PER_ORBIT;
const WARNING_TICKS = CROSSING.warningOrbits * TICKS_PER_ORBIT;
const passStart = (x: CrossingState, pass: number) => x.at + pass * CROSSING.gapOrbits * TICKS_PER_ORBIT;

/** A fresh crossing, `afterOrbits` from now. */
export const newCrossing = (tick: number): CrossingState => ({
  at: tick + CROSSING.afterOrbits * TICKS_PER_ORBIT,
  passesDone: 0,
  passesScheduled: 0,
  strikes: [],
  warned: 0,
  told: [],
  sheltered: [],
  shelterHatches: [],
});

/** The tick the last pass ends. */
export const crossingEnd = (x: CrossingState): number => passStart(x, CROSSING.passes - 1) + PASS_TICKS;

/** Where the crossing stands, for the HUD, the shelter prompt and tests. */
export interface CrossingStatus {
  phase: "coming" | "warning" | "pass" | "between" | "through";
  /** The pass under way, warned of or next, from 1. */
  pass: number;
  passes: number;
  /** Ticks until the next pass starts, or until the pass under way ends. */
  ticks: number;
  /** Crew sheltering now. */
  sheltered: number;
  /** Shelter can be ordered now: a pass is warned of or under way, and crew aren't already in. */
  canShelter: boolean;
}

export function crossingStatus(station: Station): CrossingStatus | null {
  const x = station.campaign?.crossing;
  if (!x) return null;
  const sheltered = x.sheltered.reduce((sum, g) => sum + g.crew, 0);
  const base = { passes: CROSSING.passes, sheltered };
  if (x.through || x.passesDone >= CROSSING.passes) return { ...base, phase: "through", pass: CROSSING.passes, ticks: 0, canShelter: false };
  const pass = x.passesDone;
  const start = passStart(x, pass);
  const t = station.tick;
  const phase: CrossingStatus["phase"] = t >= start ? "pass" : t >= start - WARNING_TICKS ? "warning" : pass === 0 ? "coming" : "between";
  const ticks = phase === "pass" ? start + PASS_TICKS - t : start - t;
  return { ...base, phase, pass: pass + 1, ticks, canShelter: (phase === "warning" || phase === "pass") && sheltered === 0 };
}

/** The crew aboard who could shelter: everyone not already in an escape vehicle. */
const crewOutside = (station: Station) => station.modules.filter((m) => !isSpacecraft(m.type) && m.crew > 0);

export type ShelterRejection = "sandbox" | "no-crossing" | "not-now" | "sheltering" | "no-seats";
type Result = { ok: true; station: Station } | { ok: false; reason: ShelterRejection; message: string };
const refuse = (reason: ShelterRejection, message: string): Result => ({ ok: false, reason, message });

/** Shelter crew in the escape vehicles for the coming or current pass, shutting the hatches behind them. */
export function shelterCrew(station: Station): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Shelter is part of the campaign.");
  const x = c.crossing;
  const status = crossingStatus(station);
  if (!x || !status || status.phase === "through") return refuse("no-crossing", "There's no debris crossing to shelter from.");
  if (status.sheltered > 0) return refuse("sheltering", "The crew are already sheltering.");
  if (!status.canShelter) return refuse("not-now", "Crew shelter when a pass is warned of or under way.");
  // The crew's own escape vehicles: a visitors' spacecraft is theirs (#218).
  // ...and only those not burning or in red (#219).
  const unfit = unfitForCrew(station);
  const vehicles = station.modules.filter((m) => m.type === "crew-vehicle" && !m.attachment && m.hostFor === undefined && !unfit.has(m.id));
  const room = new Map(vehicles.map((v) => [v.id, crewRoomOf(v)]));
  const outside = crewOutside(station);
  if (outside.reduce((sum, m) => sum + m.crew, 0) > [...room.values()].reduce((a, b) => a + Math.max(0, b), 0)) {
    return refuse("no-seats", "There aren't enough safe seats in the escape vehicles for everyone.");
  }
  // Crew reach a vehicle through open hatches, on their own air network (#219).
  const air = networksOf(station, "air");
  const reach = (from: ModuleId, to: ModuleId) => air.some((n) => n.moduleIds.includes(from) && n.moduleIds.includes(to));
  const sheltered: CrossingState["sheltered"] = [];
  const crew = new Map(station.modules.map((m) => [m.id, m.crew]));
  for (const m of outside) {
    let left = m.crew;
    for (const v of vehicles) {
      if (!reach(m.id, v.id)) continue;
      const take = Math.min(left, room.get(v.id) ?? 0);
      if (take <= 0) continue;
      room.set(v.id, (room.get(v.id) ?? 0) - take);
      crew.set(v.id, (crew.get(v.id) ?? 0) + take);
      sheltered.push({ from: m.id, to: v.id, crew: take });
      left -= take;
    }
    if (left > 0) return refuse("no-seats", `Crew in the ${MODULE_TYPES[m.type].name.toLowerCase()} can't reach a seat in an escape vehicle: open the hatches on the way.`);
    crew.set(m.id, left);
  }
  // Shut the hatches between the escape vehicles and the station.
  const ids = new Set(vehicles.map((v) => v.id));
  const shut = hatchesOf(station)
    .filter(({ key, closed, connection: { a, b } }) => !closed && (ids.has(a.moduleId) || ids.has(b.moduleId)) && !station.closedHatches.includes(key))
    .map((h) => h.key);
  return {
    ok: true,
    station: {
      ...station,
      modules: station.modules.map((m) => (crew.get(m.id) === m.crew ? m : { ...m, crew: crew.get(m.id) ?? 0 })),
      closedHatches: [...station.closedHatches, ...shut],
      campaign: {
        ...c,
        crossing: { ...x, sheltered, shelterHatches: shut },
        news: [...c.news, { tick: station.tick, text: "The crew are sheltering in the escape vehicles, hatches shut, until the pass is over.", change: 0 }].slice(-CAMPAIGN_ECONOMY.newsKept),
      },
    },
  };
}

/** Modules crew mustn't go into (#219): burning, or with anything in red for crew. */
function unfitForCrew(station: Station): Set<ModuleId> {
  const status = failureOf(station).modules;
  return new Set(
    station.modules
      .filter((m) => fireIn(station, m.id) !== undefined || (status[m.id]?.warnings.some((w) => w.level === "red" && w.condition !== "power") ?? false))
      .map((m) => m.id),
  );
}

/** Whether crew can come back to a module: pressurised, online, not burning or red, with room. */
function fitFor(station: Station, id: ModuleId, crew: Map<ModuleId, number>, unfit: Set<ModuleId>): number {
  const m = station.modules.find((x) => x.id === id);
  if (!m || isSpacecraft(m.type) || !MODULE_TYPES[m.type].pressurised || m.attachment || isOffline(station, id)) return 0;
  if (pressureLevel(pressureOf(station, id)) === "red" || unfit.has(id)) return 0;
  return crewRoomOf(m, crew.get(id) ?? 0);
}

/** Sheltering crew come back: to where they were if it's fit, else anywhere fit; the hatches open again. */
function endShelter(station: Station, x: CrossingState): { station: Station; crossing: CrossingState } {
  if (x.sheltered.length === 0) return { station, crossing: x };
  // Fitness is judged with the hatches still shut: a vehicle isn't opened onto air that would strand its crew.
  const crew = new Map(station.modules.map((m) => [m.id, m.crew]));
  const losing = new Set(leakAlerts(station).flatMap((a) => a.moduleIds));
  const unfit = unfitForCrew(station);
  // Where crew can walk once the shelter's own hatches open: hatches the player shut stay shut (#219).
  const opened = { ...station, closedHatches: station.closedHatches.filter((k) => !x.shelterHatches.includes(k)) };
  const air = networksOf(opened, "air");
  const reach = (from: ModuleId, to: ModuleId) => air.some((n) => n.moduleIds.includes(from) && n.moduleIds.includes(to));
  const staying: CrossingState["sheltered"] = [];
  for (const g of x.sheltered) {
    let left = Math.min(g.crew, crew.get(g.to) ?? 0);
    // Where they were if it's fit, else anywhere fit: first somewhere not losing air, then anywhere not red.
    const ids = [g.from, ...station.modules.map((m) => m.id).filter((id) => id !== g.from)];
    const places = [...ids.filter((id) => !losing.has(id)), ...ids.filter((id) => losing.has(id))];
    for (const id of places) {
      if (left === 0) break;
      if (!reach(g.to, id)) continue;
      const take = Math.min(left, fitFor(station, id, crew, unfit));
      if (take <= 0) continue;
      crew.set(id, (crew.get(id) ?? 0) + take);
      crew.set(g.to, (crew.get(g.to) ?? 0) - take);
      left -= take;
    }
    // Anyone with nowhere fit to move to stays in the escape vehicle. If the air its hatches open onto is safe,
    // only full, the shelter still ends: the hatches open and they stay aboard. Otherwise the hatches stay shut
    // until somewhere is fit.
    const around = air.find((n) => n.moduleIds.includes(g.to))?.moduleIds ?? [g.to];
    const safe = around.every((id) => id === g.to || (!losing.has(id) && !unfit.has(id)));
    if (left > 0 && !safe) staying.push({ ...g, crew: left });
  }
  const stay = new Set(staying.map((g) => g.to));
  const keep = hatchesOf(station)
    .filter(({ key, connection: { a, b } }) => x.shelterHatches.includes(key) && (stay.has(a.moduleId) || stay.has(b.moduleId)))
    .map((h) => h.key);
  return {
    station: {
      ...station,
      closedHatches: station.closedHatches.filter((k) => !x.shelterHatches.includes(k) || keep.includes(k)),
      modules: station.modules.map((m) => (crew.get(m.id) === m.crew ? m : { ...m, crew: crew.get(m.id) ?? 0 })),
    },
    crossing: { ...x, sheltered: staying, shelterHatches: keep },
  };
}

const URGENT: Record<number, string> = {
  20: "Mission control: the debris crossing is 20 orbits away. Shield the front, stock spare parts, and know where the crew will shelter.",
  10: "Mission control: 10 orbits to the debris crossing. Three passes, each a quarter orbit of strikes. Get ready.",
  5: "Mission control: 5 orbits to the debris crossing. Patch what's leaking and repair what's damaged now.",
  1: "Mission control: the debris crossing begins in an orbit. Each pass will be warned: shelter the crew, or keep them working.",
};

/** One tick of the crossing: urgent news, each pass's warning and strikes, and shelter ending with the pass. */
export function stepCrossing(station: Station): Station {
  const c = station.campaign;
  const x0 = c?.crossing;
  if (!c || !x0 || ((x0.through || x0.passesDone >= CROSSING.passes) && x0.sheltered.length === 0)) return station;
  let x = x0;
  let s = station;
  let debris = c.debris ?? newDebris(c.seed);
  let state = debris.random;
  const draw = () => {
    const r = nextRandom(state);
    state = r.state;
    return r.value;
  };
  const said: string[] = [];
  const t = station.tick;

  // Mission control grows more urgent as it nears.
  const left = (x.at - t) / TICKS_PER_ORBIT;
  for (const n of CROSSING.newsAtOrbits) {
    if (left <= n && left > 0 && !x.told.includes(n)) {
      x = { ...x, told: [...x.told, n] };
      said.push(URGENT[n] ?? `Mission control: ${n} orbits to the debris crossing.`);
    }
  }

  // Crew still sheltering after a pass, for want of fit air, come back once it's fit (unless the next pass is warned of).
  const between = x.passesDone > 0 && x.passesScheduled <= x.passesDone && x.warned <= x.passesDone;
  if (x.sheltered.length > 0 && between) {
    const ended = endShelter(s, x);
    // Anyone coming back counts, even when a group splits (#219).
    const count = (c: CrossingState) => c.sheltered.reduce((sum, g) => sum + g.crew, 0);
    if (count(ended.crossing) < count(x)) {
      s = ended.station;
      x = ended.crossing;
      if (x.sheltered.length === 0) said.push("The station's air is fit again: the sheltering crew are back aboard.");
    }
  }

  const pass = x.passesDone;
  const start = passStart(x, pass);
  // Past the last pass, only sheltering crew coming back was left to do.
  const live = pass < CROSSING.passes;
  if (live && x.warned <= pass && t >= start - WARNING_TICKS) {
    x = { ...x, warned: pass + 1 };
    said.push(`Pass ${pass + 1} of ${CROSSING.passes} of the debris crossing begins in a quarter orbit. Shelter the crew in the escape vehicles, or keep them working?`);
  }
  if (live && x.passesScheduled <= pass && t >= start) {
    // Fewer where debris is rarer (#245).
    const scale = ORBITS[s.orbit].debris;
    const min = Math.round(DIFFICULTIES[s.difficulty].crossingStrikes.min * scale);
    const max = Math.round(DIFFICULTIES[s.difficulty].crossingStrikes.max * scale);
    const n = min + Math.floor(draw() * (max - min + 1));
    const strikes = Array.from({ length: n }, () => start + Math.floor(draw() * PASS_TICKS)).sort((a, b) => a - b);
    x = { ...x, passesScheduled: pass + 1, strikes };
    said.push(`Pass ${pass + 1} of ${CROSSING.passes}: the station is in the debris.`);
  }
  while (x.strikes.length > 0 && (x.strikes[0] as number) <= t) {
    x = { ...x, strikes: x.strikes.slice(1) };
    const hit = debrisStrike(s, draw);
    s = hit.station;
    said.push(hit.strike.text);
  }
  if (live && x.passesScheduled > pass && t >= start + PASS_TICKS) {
    const ended = endShelter(s, x);
    s = ended.station;
    x = { ...ended.crossing, passesDone: pass + 1, strikes: [] };
    const last = pass + 1 >= CROSSING.passes;
    if (last) x = { ...x, through: !s.abandoned };
    const staying = x.sheltered.reduce((sum, g) => sum + g.crew, 0);
    if (staying > 0) said.push(`The station's air isn't fit to come back to: ${staying} crew stay in the escape vehicles, hatches shut, until it is. Seal off or patch the leaks.`);
    said.push(
      last
        ? s.abandoned
          ? "The debris crossing is over."
          : "Mission control: the station is through the debris crossing. Well done, all of you."
        : `Pass ${pass + 1} is over. The next comes in about ${CROSSING.gapOrbits} orbits.`,
    );
  }
  if (x === x0 && said.length === 0) return station;
  const sc = s.campaign as NonNullable<Station["campaign"]>;
  debris = { ...debris, random: state };
  return {
    ...s,
    campaign: {
      ...sc,
      crossing: x,
      debris,
      news: [...sc.news, ...said.map((text) => ({ tick: t, text, change: 0 }))].slice(-CAMPAIGN_ECONOMY.newsKept),
    },
  };
}
