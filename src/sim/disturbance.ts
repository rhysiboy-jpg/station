// Disturbance (#146): what upsets a lab's experiments. A spacecraft docking,
// unloading or waiting to undock at a port on the lab or on a module joined to
// it; a spacewalk going out from the lab or a module joined to it; or a
// crowded lab (its crew room full); an Exercise kit in use in the lab or a
// module joined to it (#254); the Centrifuge spinning near its hub (#255). A disturbed tick is a bad tick for every
// experiment in the lab. Campaign only.
import { EQUIPMENT_TYPES, isSpacecraft, MODULE_TYPES, type EquipmentType } from "./content";
import { hubOf, ringSpinning } from "./centrifuge";
import { activeSpacewalkAirlocks, jobsWorked } from "./jobs";
import { connectionsOf } from "./placement";
import { crewOf, type ModuleId, type PlacedModule, type Station } from "./station";

export type DisturbanceCause = "docking" | "unloading" | "undocking" | "spacewalk" | "crowded" | "exercise" | "spin";

/** Why a lab is disturbed: the cause, and the words an experiment card shows. */
export interface Disturbance {
  cause: DisturbanceCause;
  text: string;
}

/** The modules joined to a module by a connection, whether or not they're finished joining. */
function joinedTo(station: Station, id: ModuleId): Set<ModuleId> {
  const near = new Set<ModuleId>();
  for (const { a, b } of connectionsOf(station)) {
    if (a.moduleId === id) near.add(b.moduleId);
    if (b.moduleId === id) near.add(a.moduleId);
  }
  return near;
}

/** Whether a lab is disturbed this tick, and why; null if it's left in peace. */
export function labDisturbance(station: Station, labId: ModuleId): Disturbance | null {
  const lab = station.modules.find((m) => m.id === labId);
  if (!lab) return null;
  const near = joinedTo(station, labId);
  // At the lab, or at a module joined to it.
  const where = (m: PlacedModule) => {
    const port = [...joinedTo(station, m.id)];
    return port.includes(labId) ? "at the lab" : port.some((id) => near.has(id)) ? "next door" : null;
  };
  const c = station.campaign;
  // Only an unload crew are working on disturbs (#220): a queued one waiting for crew is quiet.
  let worked: Set<number> | undefined;
  const unloading = (id: ModuleId) => c?.jobs.some((j) => j.kind === "unload" && j.moduleId === id && (worked ??= jobsWorked(station)).has(j.id));
  for (const m of station.modules) {
    if (!isSpacecraft(m.type)) continue;
    const at = where(m);
    if (!at) continue;
    const name = MODULE_TYPES[m.type].name.toLowerCase();
    if (m.attachment?.stage === "docking") return { cause: "docking", text: `${name} docking ${at}` };
    if (unloading(m.id)) return { cause: "unloading", text: `${name} unloading ${at}` };
    if (c?.deliveries.some((d) => d.moduleId === m.id && d.leavesAt !== undefined)) return { cause: "undocking", text: `${name} getting ready to undock ${at}` };
  }
  for (const airlock of activeSpacewalkAirlocks(station)) {
    if (airlock === labId) return { cause: "spacewalk", text: "a spacewalk going out from the lab" };
    if (near.has(airlock)) return { cause: "spacewalk", text: "a spacewalk going out next door" };
  }
  // The Centrifuge spinning (#255, R31) shakes its hub: a lab joined to the hub, or to a module joined to it.
  for (const ring of station.modules) {
    if (!ringSpinning(station, ring)) continue;
    const hub = hubOf(station, ring) as PlacedModule;
    const nearHub = joinedTo(station, hub.id);
    if (nearHub.has(labId)) return { cause: "spin", text: "the Centrifuge spinning next door" };
    if ([...nearHub].some((id) => id !== ring.id && near.has(id))) return { cause: "spin", text: "the Centrifuge spinning nearby" };
  }
  // An Exercise kit in use (#254) shakes its module: the lab it's in, or a lab joined to its module.
  // In use means fitted in a module that's hooked up, online and has crew aboard the station.
  if (crewOf(station.modules) > 0) {
    const inUse = (m: PlacedModule) => !m.attachment && !station.offline.includes(m.id) && m.slots.some((s) => s !== null && (EQUIPMENT_TYPES[s] as EquipmentType).exercisesCrew !== undefined);
    if (inUse(lab)) return { cause: "exercise", text: "exercise in the lab" };
    if (station.modules.some((m) => near.has(m.id) && inUse(m))) return { cause: "exercise", text: "exercise next door" };
  }
  const room = MODULE_TYPES[lab.type].maxCrew;
  if (room > 0 && lab.crew >= room) return { cause: "crowded", text: `the lab is crowded: ${lab.crew} of ${room} crew` };
  return null;
}
