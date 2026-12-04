// Crew roles (#172, rule R13), from chapter 5: each crew member is a scientist
// or an engineer. A module's crew stays its headcount; how many of them are
// scientists sits beside it, and the rest are engineers. The campaign keeps
// how many scientists there are in all, so crew moved by an evacuation, a
// shelter or a hatch keep their roles: each tick the scientists are put back
// where crew are, labs first. Never in the sandbox, and never before chapter 5.
import { CREW_ROLES } from "./content";
import { crewOf, type PlacedModule, type Station } from "./station";

export type CrewRole = "scientist" | "engineer";

/** The station's crew roles: how many scientists in all, and whether the player has chosen them yet. */
export interface RolesState {
  scientists: number;
  chosen: boolean;
}

/** Whether crew roles are in play: from chapter 5. */
export const rolesRun = (station: Station): boolean => station.campaign?.roles !== undefined;

export const scientistsIn = (m: PlacedModule): number => Math.min(m.scientists ?? 0, m.crew);
export const engineersIn = (m: PlacedModule): number => m.crew - scientistsIn(m);

/** Everyone aboard by role. */
export function crewByRole(station: Station): { scientists: number; engineers: number } {
  const scientists = station.modules.reduce((sum, m) => sum + scientistsIn(m), 0);
  return { scientists, engineers: crewOf(station.modules) - scientists };
}

/** Whether a kind of job is upkeep, done faster by an engineer. */
export const isUpkeep = (kind: string): boolean => (CREW_ROLES.engineerJobs as readonly string[]).includes(kind);

/** Labs first, then the most crew, then the earliest built: where scientists go. */
function byPreference(modules: PlacedModule[]): PlacedModule[] {
  return [...modules].sort((a, b) => Number(b.type === "lab") - Number(a.type === "lab") || b.crew - a.crew || a.id - b.id);
}

/**
 * Puts the scientists back where crew are (#172): no module holds more
 * scientists than crew, and the station holds as many as it has (never more
 * than its crew). A module that's unchanged keeps its object.
 */
export function tidyRoles(station: Station): Station {
  const c = station.campaign;
  if (!c?.roles) return station;
  const total = Math.min(c.roles.scientists, crewOf(station.modules));
  const placed = new Map(station.modules.map((m) => [m.id, scientistsIn(m)]));
  let sum = [...placed.values()].reduce((a, b) => a + b, 0);
  // Too many: take them from modules that aren't labs first.
  for (const m of [...byPreference(station.modules)].reverse()) {
    while (sum > total && (placed.get(m.id) ?? 0) > 0) {
      placed.set(m.id, (placed.get(m.id) ?? 0) - 1);
      sum -= 1;
    }
  }
  // Too few: crew who were moved keep their role, wherever they are now.
  for (const m of byPreference(station.modules)) {
    while (sum < total && (placed.get(m.id) ?? 0) < m.crew) {
      placed.set(m.id, (placed.get(m.id) ?? 0) + 1);
      sum += 1;
    }
  }
  let changed = c.roles.scientists !== total;
  const modules = station.modules.map((m) => {
    const n = placed.get(m.id) ?? 0;
    if ((m.scientists ?? 0) === n) return m;
    changed = true;
    if (n === 0) {
      const { scientists: _none, ...rest } = m;
      return rest;
    }
    return { ...m, scientists: n };
  });
  if (!changed) return station;
  return { ...station, modules, campaign: { ...c, roles: { ...c.roles, scientists: total } } };
}

/** Roles begin (#172): half the crew aboard are scientists until the player chooses. */
export function startRoles(station: Station): Station {
  const c = station.campaign;
  if (!c || c.roles) return station;
  return tidyRoles({ ...station, campaign: { ...c, roles: { scientists: Math.floor(crewOf(station.modules) / 2), chosen: false } } });
}

export type RolesRejection = "sandbox" | "no-roles" | "chosen" | "bad-headcount";

/** The player's choice of roles, once, when chapter 5 opens: how many of the crew aboard are scientists. */
export function chooseRoles(station: Station, scientists: number): { ok: true; station: Station } | { ok: false; reason: RolesRejection; message: string } {
  const c = station.campaign;
  if (!c) return { ok: false, reason: "sandbox", message: "Crew roles are part of the campaign." };
  if (!c.roles) return { ok: false, reason: "no-roles", message: "Crew roles come with chapter 5." };
  if (c.roles.chosen) return { ok: false, reason: "chosen", message: "The crew's roles are set. New crew bring theirs with them." };
  const crew = crewOf(station.modules);
  if (!Number.isInteger(scientists) || scientists < 0 || scientists > crew) {
    return { ok: false, reason: "bad-headcount", message: `Choose between 0 and ${crew} scientists.` };
  }
  // Start from nobody placed, so the new total goes where it belongs.
  const cleared = station.modules.map((m) => {
    if (m.scientists === undefined) return m;
    const { scientists: _gone, ...rest } = m;
    return rest;
  });
  return { ok: true, station: tidyRoles({ ...station, modules: cleared, campaign: { ...c, roles: { scientists, chosen: true } } }) };
}
