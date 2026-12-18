// Crew records (#235, ADR 0009): in the campaign each crew member carries a
// record (an id, a role once roles run, the tick they came aboard) and a place
// in a module, for Fatigue and for choosing who goes home. Crew aren't walked
// around: modules keep their headcount (and scientists) as they always have,
// and every system that moves crew moves those counts. The records follow
// them: after each command and each tick, `tidyCrew` puts each module's
// records back in line with its counts, keeping who was where and moving the
// longest aboard first when a module has too many. Crew who arrive get a fresh
// record; crew who leave take theirs with them. Never in the sandbox.
import { scientistsIn, type CrewRole } from "./roles";
import type { ModuleId, PlacedModule, Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

/** One crew member, in the campaign. */
export interface CrewMember {
  id: number;
  /** Their role, once roles run (#172): before chapter 5 they have none. */
  role?: CrewRole;
  /** The tick they came aboard. */
  arrived: number;
  /** The module they're in. */
  moduleId: ModuleId;
  /** Ticks taken off their Fatigue count by rest (#254): exercise slows it. Absent is none. */
  rest?: number;
  /** Recovering from Fatigue in a Centrifuge ring (#255): set once fatigued there, until their count is back to nothing. */
  recovering?: true;
}

/** A module's crew places by role: scientists and engineers once roles run, otherwise just crew. */
function placesOf(m: PlacedModule, roles: boolean): { scientist: number; engineer: number; any: number } {
  if (!roles) return { scientist: 0, engineer: 0, any: m.crew };
  const scientist = scientistsIn(m);
  return { scientist, engineer: m.crew - scientist, any: 0 };
}

/** The newest aboard first, so the longest aboard are the ones who move or leave. */
const newestFirst = (a: CrewMember, b: CrewMember) => b.arrived - a.arrived || b.id - a.id;

/** Whether the records already match every module's counts: the usual case, checked cheaply. */
function inLine(station: Station, members: CrewMember[], roles: boolean): boolean {
  const byModule = new Map<ModuleId, { n: number; scientists: number; roleless: number }>();
  for (const p of members) {
    const x = byModule.get(p.moduleId) ?? { n: 0, scientists: 0, roleless: 0 };
    x.n += 1;
    if (p.role === "scientist") x.scientists += 1;
    if (p.role === undefined) x.roleless += 1;
    byModule.set(p.moduleId, x);
  }
  let counted = 0;
  for (const m of station.modules) {
    const x = byModule.get(m.id) ?? { n: 0, scientists: 0, roleless: 0 };
    if (x.n !== m.crew) return false;
    if (roles ? x.roleless > 0 || x.scientists !== scientistsIn(m) : x.n !== x.roleless) return false;
    counted += x.n;
  }
  return counted === members.length;
}

/**
 * Puts the crew records back in line with the modules' counts (#235). A
 * station already in line is returned as it is.
 */
export function tidyCrew(station: Station): Station {
  const c = station.campaign;
  if (!c) return station;
  const roles = c.roles !== undefined;
  if (inLine(station, c.members, roles)) return station;

  const here = new Map<ModuleId, CrewMember[]>();
  const loose: CrewMember[] = [];
  const modules = new Map(station.modules.map((m) => [m.id, m]));
  for (const p of c.members) {
    if (!modules.has(p.moduleId)) loose.push(p);
    else here.set(p.moduleId, [...(here.get(p.moduleId) ?? []), p]);
  }

  // Each module keeps the newest of its own crew, by role, up to its places; the rest go loose.
  const kept: CrewMember[] = [];
  const open: { moduleId: ModuleId; role: CrewRole | undefined }[] = [];
  const as = (p: CrewMember, role: CrewRole | undefined, moduleId = p.moduleId): CrewMember => {
    const { role: _old, ...rest } = p;
    return { ...rest, moduleId, ...(role ? { role } : {}) };
  };
  for (const m of station.modules) {
    const places = placesOf(m, roles);
    const mine = (here.get(m.id) ?? []).sort(newestFirst);
    const used = new Set<number>();
    /** Keeps up to `n` of `from` as `role`; returns how many places are still open. */
    const take = (role: CrewRole | undefined, n: number, from: CrewMember[]): number => {
      let left = n;
      for (const p of from) {
        if (left === 0) break;
        if (used.has(p.id)) continue;
        used.add(p.id);
        kept.push(as(p, role));
        left -= 1;
      }
      return left;
    };
    const fill = (role: CrewRole | undefined, n: number) => {
      for (let i = 0; i < n; i++) open.push({ moduleId: m.id, role });
    };
    if (!roles) fill(undefined, take(undefined, places.any, mine));
    else {
      // Those with the role first, then any who have none yet.
      const roleless = mine.filter((p) => p.role === undefined);
      const sci = take("scientist", places.scientist, mine.filter((p) => p.role === "scientist"));
      const eng = take("engineer", places.engineer, mine.filter((p) => p.role === "engineer"));
      fill("scientist", take("scientist", sci, roleless));
      fill("engineer", take("engineer", eng, roleless));
    }
    for (const p of mine) if (!used.has(p.id)) loose.push(p);
  }

  // Open places take loose crew (moved there), the same role first, then anyone; then newcomers.
  loose.sort((a, b) => a.arrived - b.arrived || a.id - b.id);
  let nextMemberId = c.nextMemberId;
  for (const place of open) {
    const same = loose.findIndex((p) => p.role === place.role);
    const i = same >= 0 ? same : loose.length > 0 ? 0 : -1;
    if (i >= 0) kept.push(as(loose.splice(i, 1)[0] as CrewMember, place.role, place.moduleId));
    else {
      kept.push({ id: nextMemberId, arrived: station.tick, moduleId: place.moduleId, ...(place.role ? { role: place.role } : {}) });
      nextMemberId += 1;
    }
  }
  // Loose crew with no place left have gone home.
  kept.sort((a, b) => a.id - b.id);
  return { ...station, campaign: { ...c, members: kept, nextMemberId } };
}

/** A crew member as the player sees them: where they are, their role, and how long they've been aboard. */
export interface CrewMemberReport extends CrewMember {
  orbitsAboard: number;
}

/** Everyone aboard, by record (#235): none in the sandbox. */
export function crewMembers(station: Station): CrewMemberReport[] {
  return (station.campaign?.members ?? []).map((p) => ({ ...p, orbitsAboard: (station.tick - p.arrived) / TICKS_PER_ORBIT }));
}
