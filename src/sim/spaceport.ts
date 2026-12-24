// The Spaceport and Tourism (#257, R33): tourists' ships dock only at a
// Spaceport, and sleep on the modules joined to it.
import { isSpacecraft } from "./content";
import { connectionsIn } from "./placement";
import { bedsOf, type ModuleId, type PlacedModule, type Station } from "./station";

/** The modules joined to a module by a connection. */
function joinedIn(modules: PlacedModule[], id: ModuleId): ModuleId[] {
  const near: ModuleId[] = [];
  for (const { a, b } of connectionsIn(modules)) {
    if (a.moduleId === id) near.push(b.moduleId);
    if (b.moduleId === id) near.push(a.moduleId);
  }
  return near;
}

/** The Spaceport a module is docked at, if any. */
export function spaceportOf(modules: PlacedModule[], id: ModuleId): PlacedModule | undefined {
  const near = new Set(joinedIn(modules, id));
  return modules.find((m) => m.type === "spaceport" && near.has(m.id));
}

/** Whether a running contract's visitors are tourists (#257). */
export function touristsFor(station: Station, runId: number | undefined): boolean {
  if (runId === undefined) return false;
  const host = station.campaign?.contracts.find((r) => r.id === runId)?.contract.host;
  return host?.kind === "visitors" && host.tourism === true;
}

/**
 * Beds spare for the visitors docked at each Spaceport, counting only the
 * beds on the modules joined to it (R33); the fewest, or undefined if no
 * visitors are docked at one.
 */
export function spaceportBedsSpare(station: Station): number | undefined {
  let fewest: number | undefined;
  for (const port of station.modules) {
    if (port.type !== "spaceport" || port.attachment) continue;
    const near = joinedIn(station.modules, port.id)
      .map((id) => station.modules.find((m) => m.id === id))
      .filter((m): m is PlacedModule => m !== undefined && !m.attachment);
    const visitors = near.filter((m) => isSpacecraft(m.type)).reduce((sum, m) => sum + (m.visitors ?? 0), 0);
    if (visitors === 0) continue;
    const spare = bedsOf(near) - visitors;
    fewest = fewest === undefined ? spare : Math.min(fewest, spare);
  }
  return fewest;
}

/** The modules the tourists' holiday hangs on: their ship, its Spaceport and the modules joined to that. */
export function touristModules(station: Station): { ids: Set<ModuleId>; ship: PlacedModule }[] {
  const out: { ids: Set<ModuleId>; ship: PlacedModule }[] = [];
  for (const ship of station.modules) {
    if (!ship.visitors || ship.attachment || !touristsFor(station, ship.hostFor)) continue;
    const port = spaceportOf(station.modules, ship.id);
    const ids = new Set<ModuleId>([ship.id]);
    if (port) {
      ids.add(port.id);
      for (const id of joinedIn(station.modules, port.id)) ids.add(id);
    }
    out.push({ ids, ship });
  }
  return out;
}
