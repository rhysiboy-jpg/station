// Docking (campaign): a module that arrives on a launch waits in the dock
// queue until the player picks a free port. It then flies itself in over about
// a quarter orbit, joining nothing until it's done. A module with equipment
// slots then needs a hook-up spacewalk before anything but air passes.
import { DOCKING_TICKS, MODULE_TYPES, type ModuleTypeId } from "./content";
import type { GridCell, Rotation } from "./geometry";
import { withHookUp } from "./jobs";
import { checkPlacement, type PlacementCheck } from "./placement";
import { newModule, type Station } from "./station";

/** A module that has arrived and is waiting for a port. */
export interface Arrival {
  id: number;
  module: ModuleTypeId;
  /** Crew aboard, for a crew capsule: they come aboard with it. */
  crew?: number;
}

export type DockRejection = "sandbox" | "no-such-arrival" | "docking-busy" | Extract<PlacementCheck, { ok: false }>["reason"];
type Result = { ok: true; station: Station } | { ok: false; reason: DockRejection; message: string };

export function dockModule(station: Station, arrivalId: number, position: GridCell, rotation: Rotation): Result {
  const c = station.campaign;
  if (!c) return { ok: false, reason: "sandbox", message: "Docking is part of the campaign." };
  const arrival = c.arrivals.find((a) => a.id === arrivalId);
  if (!arrival) return { ok: false, reason: "no-such-arrival", message: "There's no such module waiting to dock." };
  if (station.modules.some((m) => m.attachment?.stage === "docking")) {
    return { ok: false, reason: "docking-busy", message: "Another module is docking. Wait for it to finish." };
  }
  const placement = { type: arrival.module, position, rotation };
  const check = checkPlacement(station, placement);
  if (!check.ok) return check;
  const module = {
    ...newModule(station.nextModuleId, placement),
    crew: arrival.crew ?? 0,
    attachment: { stage: "docking" as const, until: station.tick + DOCKING_TICKS },
  };
  return {
    ok: true,
    station: {
      ...station,
      modules: [...station.modules, module],
      nextModuleId: station.nextModuleId + 1,
      campaign: { ...c, arrivals: c.arrivals.filter((a) => a !== arrival) },
    },
  };
}

/**
 * Modules that have finished docking this tick: those with slots wait for a
 * hook-up spacewalk (queued now); the rest are joined at once. Returns the
 * station and news for each.
 */
export function finishDocking(station: Station): { station: Station; news: string[] } {
  const news: string[] = [];
  let next = station;
  for (const m of station.modules) {
    if (m.attachment?.stage !== "docking" || m.attachment.until > station.tick) continue;
    const type = MODULE_TYPES[m.type];
    const needsHookUp = type.slots > 0;
    next = {
      ...next,
      modules: next.modules.map((x) => {
        if (x.id !== m.id) return x;
        if (needsHookUp) return { ...x, attachment: { stage: "hook-up" as const } };
        const { attachment: _done, ...joined } = x;
        return joined;
      }),
    };
    if (needsHookUp) next = withHookUp(next, m.id);
    news.push(
      needsHookUp
        ? `The ${type.name.toLowerCase()} has docked. A hook-up spacewalk will connect its power, cooling, water and data.`
        : `The ${type.name.toLowerCase()} has docked and is connected.`,
    );
  }
  return { station: next, news };
}
