// Who is about to leave the station, and in which spacecraft (#388): so that
// they can be shown on their way to it. A forecast, by the same rules that send
// them home: it changes nothing.
import { tidyCrew } from "./crewRecords";
import { finishRotations, hostedLeaves } from "./docking";
import type { ModuleId, Station } from "./station";

export interface LeavingSoon {
  /** Crew a rotation sends home, by record, and the spacecraft each goes in. */
  crew: Map<number, ModuleId>;
  /** Visiting spacecraft whose stay is over. */
  hosted: Set<ModuleId>;
}

/** Whoever leaves within this many ticks, as far as the station knows now. */
export function leavingSoon(station: Station, ticks: number): LeavingSoon {
  const crew = new Map<number, ModuleId>();
  const hosted = new Set<ModuleId>();
  const c = station.campaign;
  if (!c) return { crew, hosted };
  const by = station.tick + ticks;
  for (const m of station.modules) if (m.hostFor !== undefined && (hostedLeaves(station, m.id) ?? Infinity) <= by) hosted.add(m.id);
  let next = station;
  for (const { rotation } of [...c.decisions].sort((a, b) => (a.rotation?.handoverUntil ?? 0) - (b.rotation?.handoverUntil ?? 0))) {
    if (!rotation || rotation.handoverUntil > by) continue;
    const before = next;
    next = tidyCrew(finishRotations({ ...before, tick: Math.max(before.tick, rotation.handoverUntil) }).station);
    const vehicle = before.modules.find((m) => !next.modules.some((x) => x.id === m.id));
    const staying = new Set(next.campaign?.members.map((p) => p.id));
    if (vehicle) for (const p of before.campaign?.members ?? []) if (!staying.has(p.id)) crew.set(p.id, vehicle.id);
  }
  return { crew, hosted };
}
