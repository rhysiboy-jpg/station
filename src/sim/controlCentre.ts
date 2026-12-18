// The Control centre (#240, rule R23): each module on a data network with a
// working Control centre can run its output equipment at Normal, Boost or
// Economy. Boost and Economy scale that equipment's output, power draw and
// wear by the multipliers in data; anywhere else a module runs at Normal.
import { CONTROL_CENTRE, type EquipmentTypeId } from "./content";
import { does, type EquipmentRole } from "./equipmentRoles";
import { remembered } from "./memo";
import { networksOf } from "./networks";
import { isOffline, type ModuleId, type PlacedModule, type Station } from "./station";

export type RunMode = "normal" | "boost" | "economy";

/** The equipment a setting changes: whatever has an output. Never experiment racks, antennas, power or cooling. */
const CONTROLLED: EquipmentRole[] = ["makes-air", "recycles-water", "grows-food", "makes-spares"];

export const isControlled = (e: EquipmentTypeId): boolean => CONTROLLED.some((role) => does(e, role));

/** Whether a module has anything a setting would change. */
export const hasControlled = (m: PlacedModule): boolean => [...m.slots, ...m.hardpoints].some((e) => e !== null && isControlled(e));

const working = (station: Station, m: PlacedModule) => m.type === "control-centre" && !m.attachment && !isOffline(station, m.id);

/** The modules a working Control centre reaches over the data network. */
const reached = remembered((station: Station): ReadonlySet<ModuleId> => {
  const centres = station.modules.filter((m) => working(station, m));
  if (centres.length === 0) return new Set();
  const ids = new Set<ModuleId>();
  for (const n of networksOf(station, "data")) {
    if (centres.some((c) => n.moduleIds.includes(c.id))) for (const id of n.moduleIds) ids.add(id);
  }
  return ids;
});

/** Whether a working Control centre reaches a module, so its setting applies. */
export const controlReaches = (station: Station, moduleId: ModuleId): boolean => reached(station).has(moduleId);

/** The mode a module actually runs at: its setting where a Control centre reaches it, Normal anywhere else. */
export function modeOf(station: Station, m: PlacedModule): RunMode {
  if (!m.mode) return "normal";
  return controlReaches(station, m.id) ? m.mode : "normal";
}

/** What a module's mode multiplies for one piece of its equipment: 1 for anything it doesn't control. */
export function modeFactor(station: Station, m: PlacedModule, e: EquipmentTypeId, what: "output" | "draw" | "wear"): number {
  if (!m.mode || !isControlled(e)) return 1;
  const mode = modeOf(station, m);
  return mode === "normal" ? 1 : CONTROL_CENTRE[mode][what];
}

/** Why a module's setting doesn't apply, in words, or undefined if a Control centre reaches it. */
export function whyNotControlled(station: Station, moduleId: ModuleId): string | undefined {
  if (controlReaches(station, moduleId)) return undefined;
  const centres = station.modules.filter((m) => m.type === "control-centre");
  if (centres.length === 0) return "there's no Control centre aboard";
  if (centres.every((c) => c.attachment)) return "the Control centre isn't hooked up yet";
  if (centres.every((c) => c.attachment || isOffline(station, c.id))) return "the Control centre is offline";
  return "it isn't on the Control centre's data network";
}

/** A module's setting as the inspector shows it (#240): none for a module with nothing to set. */
export interface ModeReading {
  /** What the player chose. */
  set: RunMode;
  /** What it runs at now. */
  running: RunMode;
  /** Why it runs at Normal against its setting, or why it can't be set. */
  why?: string;
}

export function modeReading(station: Station, moduleId: ModuleId): ModeReading | undefined {
  const m = station.modules.find((x) => x.id === moduleId);
  if (!m || !hasControlled(m)) return undefined;
  if (!station.modules.some((x) => x.type === "control-centre") && !m.mode) return undefined;
  const why = whyNotControlled(station, moduleId);
  return { set: m.mode ?? "normal", running: modeOf(station, m), ...(why ? { why } : {}) };
}

export type ModeRejection = "no-such-module" | "nothing-to-set" | "no-control";
type Result = { ok: true; station: Station } | { ok: false; reason: ModeRejection; message: string };

/** Sets a module to Normal, Boost or Economy (#240): only where a working Control centre reaches it. */
export function setMode(station: Station, moduleId: ModuleId, mode: RunMode): Result {
  const m = station.modules.find((x) => x.id === moduleId);
  if (!m) return { ok: false, reason: "no-such-module", message: "There is no module there." };
  if (!hasControlled(m)) return { ok: false, reason: "nothing-to-set", message: "Nothing in this module makes anything a Control centre can tune." };
  const why = whyNotControlled(station, moduleId);
  if (why && mode !== "normal") return { ok: false, reason: "no-control", message: `It can't be set: ${why}.` };
  const { mode: _was, ...rest } = m;
  const next: PlacedModule = mode === "normal" ? rest : { ...rest, mode };
  return { ok: true, station: { ...station, modules: station.modules.map((x) => (x === m ? next : x)) } };
}
