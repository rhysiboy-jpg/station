// What each piece of equipment on the station is doing now (#269), for the
// Illustrated look: solar panels turning to the sun and dark in Eclipse,
// radiators glowing with the heat they dump, lab racks blinking while they
// work. Read from the station's reports; nothing here touches the simulation.
import { EQUIPMENT_TYPES, orbitOf, primaryRole, stationReadings, type ModuleId, type PlacedModule, type Station } from "../sim";
import { panelState, radiatorGlow, type EquipmentState } from "./equipmentLook";

/** Where a piece is mounted: a module's hardpoint or slot, by index. */
export const mountId = (moduleId: ModuleId, where: "hardpoint" | "slot", index: number): string => `${moduleId}:${where === "hardpoint" ? "h" : "s"}${index}`;

/** The slots of a module's working racks, those powered and tended, in slot order: as many as its readings say. */
export function workingRacks(station: Station, m: PlacedModule): number[] {
  const { power, data } = stationReadings(station);
  const working = data.modules[m.id]?.racksWorking ?? 0;
  if (working === 0) return [];
  const running = power.modules[m.id]?.running.slots ?? [];
  return m.slots.flatMap((id, i) => (id && primaryRole(id) === "makes-data" && running[i] === true ? [i] : [])).slice(0, working);
}

/** The slots of a module's Exercise kits that are running. */
export function workingKits(station: Station, m: PlacedModule): number[] {
  const kits = m.slots.flatMap((id, i) => (id && primaryRole(id) === "keeps-fit" ? [i] : []));
  if (kits.length === 0) return kits;
  const running = stationReadings(station).power.modules[m.id]?.running.slots ?? [];
  return kits.filter((i) => running[i] === true);
}

/** Each mounted piece's state, by mountId, with this much of the view in night. */
export function equipmentStates(station: Station, night: number): Record<string, EquipmentState> {
  // The panels' own readings, so each is worked out once for a station (#318).
  const { power, heat } = stationReadings(station);
  const progress = orbitOf(station).progress;
  const panel = panelState(progress, night);
  const states: Record<string, EquipmentState> = {};
  for (const m of station.modules) {
    const running = power.modules[m.id]?.running ?? { slots: [], hardpoints: [] };
    const network = heat.networks.find((n) => n.moduleIds.includes(m.id));
    m.hardpoints.forEach((id, i) => {
      if (!id) return;
      const role = primaryRole(id);
      if (role === "makes-power") states[mountId(m.id, "hardpoint", i)] = { panel };
      else if (role === "rejects-heat") states[mountId(m.id, "hardpoint", i)] = { glow: radiatorGlow(network?.load ?? 0, network?.capacity ?? 0, running.hardpoints[i] === true) };
    });
    // The module's working racks blink, in slot order; its untended ones are just lit.
    const working = workingRacks(station, m);
    m.slots.forEach((id, i) => {
      if (!id || EQUIPMENT_TYPES[id].mount !== "internal") return;
      const on = running.slots[i] === true;
      let light: EquipmentState["light"] = on ? "on" : "off";
      if (working.includes(i)) light = "blinking";
      states[mountId(m.id, "slot", i)] = { light };
    });
  }
  return states;
}
