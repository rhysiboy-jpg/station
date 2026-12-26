// What a module's details say first (#372): its state in a word, what's wrong and what fixes it, and the
// main figure each folded group shows. Pure: no DOM, so it's tested directly.
import {
  BATTERY_FLOORS,
  cutOffFromAirOf,
  EQUIPMENT_TYPES,
  FIRE,
  fireIn,
  foundLeakIn,
  hardpointsOf,
  isDamaged,
  JOB_TICKS,
  LOWEST_PRIORITY,
  MODULE_TYPES,
  moduleWaitsOf,
  offlineWhy,
  PATCH_SPARES,
  pieceWear,
  REFIT_SPARES,
  sealedOff,
  smokeLevel,
  co2Level,
  o2Level,
  pressureLevel,
  pressureOf,
  stationReadings,
  temperatureLevel,
  type Command,
  type EquipmentTypeId,
  type Level,
  type MountRef,
  type PlacedModule,
  type Priority,
  type ShedReason,
  type Station,
  type Warning,
} from "../sim";
import { heatWhy } from "./contractCards";
import { seconds, warningText } from "./hud";
import { orbitsLong } from "./words";

export type Tone = "" | "warn" | "bad";

export interface Problem {
  /** What it is, for its mark in the page: `data-<mark>`. */
  mark: string;
  tone: Tone;
  title: string;
  /** What it means and what fixes it. */
  text: string;
  /** The button that fixes it; or what's queued to. */
  action?: { label: string; data: Record<string, string>; command: Command };
  queued?: string;
}

const kw = (n: number) => n.toFixed(1);
const name = (station: Station, id: number) => {
  const m = station.modules.find((x) => x.id === id);
  return m ? MODULE_TYPES[m.type].name : "Module";
};

/** Its state in a word or two, beside its name. */
export function moduleState(station: Station, module: PlacedModule): { text: string; tone: Tone } {
  const failure = stationReadings(station).failure.modules[module.id];
  const power = stationReadings(station).power.modules[module.id];
  if (station.burntOut.includes(module.id)) return { text: "Burnt out", tone: "bad" };
  if (failure?.offline) return { text: "Offline", tone: "bad" };
  const wait = moduleWaitsOf(station).find((w) => w.moduleId === module.id);
  if (wait) return { text: WAITS[wait.kind], tone: "" };
  if (failure?.level === "red") return { text: "Unsafe", tone: "bad" };
  if (power && !power.powered) return { text: "No power", tone: "bad" };
  if (failure?.level === "yellow") return { text: "Needs attention", tone: "warn" };
  return { text: "Working", tone: "" };
}

export const WAITS = { docking: "Docking", "hook-up": "Hook-up", unloading: "Unloading", handover: "Handover", "spin-up": "Spinning up" } as const;

/** What puts a reading right, where the game's own words don't say already. */
function fixFor(station: Station, module: PlacedModule, w: Warning): string {
  switch (w.condition) {
    case "temperature": {
      const why = heatWhy(station, module.id, "module");
      return why ? `${why[0]?.toUpperCase()}${why.slice(1)}.` : "It makes less heat than its cooling can take: it's on its way down.";
    }
    case "o2":
      return "The air needs more oxygen generators working, or fewer crew.";
    case "co2":
      return "The air needs more CO₂ scrubbers working, or fewer crew.";
    case "pressure":
      return "Find the leak and patch it, or close hatches to seal it off.";
    case "smoke":
      return "Put the fire out, or close hatches to keep its smoke in.";
    case "water":
      return "Launch more water, or fit a water recycler.";
    case "food":
      return "Launch more food.";
    case "power": {
      const power = stationReadings(station).power.modules[module.id];
      const reason = power && Object.values(power.shed).find((r) => r !== undefined);
      return `Some of its equipment is off: ${shedText(reason)}.`;
    }
  }
}

/** Everything wrong with a module, worst first, each with what fixes it; then what it's waiting for. */
export function moduleProblems(station: Station, module: PlacedModule): Problem[] {
  const out: Problem[] = [];
  const campaign = station.campaign;
  const id = module.id;
  const queued = (kind: string) => campaign?.jobs.some((j) => j.moduleId === id && j.kind === kind) ?? false;

  // A fire (#165): fight it with extinguishers, or seal it off.
  const fire = campaign ? fireIn(station, id) : undefined;
  if (campaign && fire) {
    const needed = FIRE.extinguishers[fire.size];
    out.push({
      mark: "fire",
      tone: "bad",
      title: "Fire",
      text: `A ${fire.size} fire is burning here${fire.size === "small" ? ": it will grow" : ": it will spread through open hatches"}. Fighting it takes ${needed} ${needed === 1 ? "extinguisher" : "extinguishers"} (${campaign.cargo.extinguishers ?? 0} in the hold).`,
      ...(queued("fight-fire") ? { queued: "Crew are queued to fight it." } : { action: { label: "Fight fire", data: { "fight-fire": "" }, command: { type: "queue-fight-fire", moduleId: id } } }),
    });
  }

  // Burnt out (#166): offline, everything inside damaged, until crew refit it.
  const burnt = campaign && station.burntOut.includes(id) && !fire;
  if (burnt) {
    out.push({
      mark: "burnt-out",
      tone: "bad",
      title: "Burnt out",
      text: `A fire burnt itself out here. The module is offline and everything inside is damaged. A refit takes ${REFIT_SPARES} kg of spare parts (${Math.floor(campaign.cargo.spares ?? 0)} kg in the hold) and ${orbitsLong(JOB_TICKS.refit)} of crew work.`,
      ...(queued("refit") ? { queued: "Crew are queued to refit it." } : { action: { label: "Refit", data: { refit: "" }, command: { type: "queue-refit", moduleId: id } } }),
    });
  }

  // A found leak can be patched (#156).
  const leak = campaign && MODULE_TYPES[module.type].pressurised ? foundLeakIn(station, id) : undefined;
  if (campaign && leak) {
    out.push({
      mark: "leak",
      tone: "bad",
      title: "Leak",
      text: `A ${leak.size} leak is here. Patching it takes ${PATCH_SPARES[leak.size]} kg of spare parts (${Math.floor(campaign.cargo.spares ?? 0)} kg in the hold).`,
      ...(queued("patch") ? { queued: "Crew are queued to patch it." } : { action: { label: "Patch", data: { "leak-job": "patch" }, command: { type: "queue-patch", moduleId: id } } }),
    });
  }

  // Offline, or how long until it is; then each reading that's off.
  const failure = stationReadings(station).failure.modules[id];
  if (failure?.offline && !burnt) out.push({ mark: "offline", tone: "bad", title: "Offline", text: offlineWhy(station, module) });
  else if (failure && failure.ticksToOffline !== null) {
    out.push({ mark: "offline", tone: "bad", title: `Offline in ${seconds(failure.ticksToOffline)} at 1×`, text: "Unless what's in red is put right." });
  }
  for (const w of [...(failure?.warnings ?? [])].sort((a, b) => Number(b.level === "red") - Number(a.level === "red"))) {
    out.push({ mark: "warning", tone: w.level === "red" ? "bad" : "warn", title: warningText(w), text: fixFor(station, module, w) });
  }

  // Why it doesn't share the station's air, if it doesn't.
  if (sealedOff(station, id)) {
    out.push({ mark: "sealed", tone: "warn", title: "Sealed off", text: "A closed hatch keeps it from the station's air. Click the hatch to open it." });
  } else if (cutOffFromAirOf(station).includes(id)) {
    out.push({ mark: "sealed", tone: "warn", title: "Cut off from the station's air", text: "It's joined only through truss, which carries no air. Join it to a pressurised module." });
  }

  // A connection that holds the network back.
  for (const { other, pj, hj } of connectionsOf(station, module)) {
    const full = [pj.bottleneck ? { what: "Power", ...pj } : null, hj?.bottleneck ? { what: "Heat", ...hj } : null];
    for (const c of full) {
      if (c) out.push({ mark: "full", tone: "warn", title: `${c.what} connection to the ${name(station, other).toLowerCase()} is full`, text: `${kw(Math.abs(c.flow))} of ${c.capacity} kW. Build a second way round, or ${c.what === "Power" ? "make power nearer to where it's used" : "fit radiators nearer to where it's made"}.` });
    }
  }

  // While a leak is still hidden, any module can be searched.
  if (campaign && MODULE_TYPES[module.type].pressurised && !leak && station.leaks.some((l) => !l.found)) {
    out.push({
      mark: "leak",
      tone: "warn",
      title: "Air is being lost somewhere",
      text: `Crew can search this module: about ${orbitsLong(JOB_TICKS["find-leak"])}.`,
      ...(queued("find-leak") ? { queued: "Crew are queued to search it." } : { action: { label: "Find leak", data: { "leak-job": "find-leak" }, command: { type: "queue-find-leak", moduleId: id } } }),
    });
  }

  // A timed wait: how far along, and how long is left.
  const wait = moduleWaitsOf(station).find((w) => w.moduleId === id);
  if (wait) {
    const left = seconds(wait.ticksLeft);
    const crewWork = wait.kind === "hook-up" || wait.kind === "unloading";
    out.push({
      mark: wait.kind === "spin-up" ? "spin-up" : "wait",
      tone: "",
      title: `${WAITS[wait.kind]} · ${Math.floor(wait.progress * 100)}% · ${crewWork ? `about ${left} of crew work left` : `${left} left`} at 1×`,
      text: wait.kind === "spin-up" ? "Its beds can be used once it's spun up." : "",
    });
  }
  return out;
}

/** Each connection to a neighbour: its power, and its heat if it carries any. */
export function connectionsOf(station: Station, module: PlacedModule) {
  const { power, heat } = stationReadings(station);
  return power.connections
    .filter((j) => j.a === module.id || j.b === module.id)
    .map((pj) => ({ other: pj.a === module.id ? pj.b : pj.a, pj, hj: heat.connections.find((h) => (h.a === pj.a && h.b === pj.b) || (h.a === pj.b && h.b === pj.a)) }));
}

export interface Figure {
  figure: string;
  tone?: "warn" | "bad";
}
const toned = (figure: string, tone: Tone): Figure => (tone ? { figure, tone } : { figure });
const toneOf = (level: Level): Tone => (level === "red" ? "bad" : level === "yellow" ? "warn" : "");
const worst = (...tones: Tone[]): Tone => (tones.includes("bad") ? "bad" : tones.includes("warn") ? "warn" : "");

/** Equipment: what's damaged or due for service, or else how much of its room is taken. */
export function equipmentFigure(station: Station, module: PlacedModule): Figure {
  const hardpoints = hardpointsOf(station, module);
  const pieces: { mount: MountRef; equipment: EquipmentTypeId }[] = [
    ...module.slots.flatMap((equipment, index) => (equipment ? [{ mount: { kind: "slot" as const, index }, equipment }] : [])),
    ...hardpoints.flatMap((h) => (h.equipment ? [{ mount: { kind: "hardpoint" as const, index: h.index }, equipment: h.equipment }] : [])),
  ];
  const damaged = pieces.filter((p) => isDamaged(station, module.id, p.mount.index, p.mount.kind)).length;
  if (damaged > 0) return toned(`${damaged} damaged`, "bad");
  const due = pieces.filter((p) => pieceWear(station, module.id, p.mount, p.equipment)?.due).length;
  if (due > 0) return toned(`${due} due for service`, "warn");
  const room = module.slots.length + hardpoints.length;
  return { figure: room === 0 ? "no room for any" : `${pieces.length} of ${room} fitted` };
}

/** Crew and air: who's here of how many, and whether the air is good. Null where nobody can be. */
export function crewFigure(station: Station, module: PlacedModule): Figure | null {
  const air = stationReadings(station).lifeSupport.modules[module.id];
  if (!air) return null;
  const tone = worst(toneOf(o2Level(air.o2)), toneOf(co2Level(air.co2)), toneOf(smokeLevel(air.smoke)), toneOf(pressureLevel(pressureOf(station, module.id))));
  return toned(`${module.crew} of ${MODULE_TYPES[module.type].maxCrew} · ${tone === "bad" ? "unsafe" : tone === "warn" ? "stale" : "good"} air`, tone);
}

/** Power and heat: what it uses, and how warm it is. */
export function powerFigure(station: Station, module: PlacedModule): Figure | null {
  const { power, heat } = stationReadings(station);
  const p = power.modules[module.id];
  const h = heat.modules[module.id];
  if (!p && !h) return null;
  const parts = [...(p ? [p.powered && !p.offline ? `${kw(p.draw)} kW` : "no power"] : []), ...(h ? [`${h.temperature.toFixed(1)} °C`] : [])];
  return toned(parts.join(" · "), worst(p && (p.offline || !p.powered) ? "bad" : p && p.draw < p.demand ? "warn" : "", h ? toneOf(temperatureLevel(h.temperature)) : ""));
}

export function connectionsFigure(station: Station, module: PlacedModule): Figure {
  const all = connectionsOf(station, module);
  const full = all.filter(({ pj, hj }) => pj.bottleneck || hj?.bottleneck).length;
  return full > 0 ? toned(`${full} of ${all.length} full`, "warn") : { figure: all.length === 0 ? "none" : String(all.length) };
}

const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth"];

/** When a piece is shed (its Priority), in words. */
export function shedOrder(priority: Priority): string {
  const place = LOWEST_PRIORITY - priority;
  const when = priority === 1 ? "last" : ORDINALS[place];
  const floor = BATTERY_FLOORS[priority];
  return `When power runs short it's ${when} to be shed. On batteries it runs ${floor === 0 ? "until they're empty" : `down to ${Math.round(floor * 100)}% charge`}.`;
}

/** Whether a piece uses power, so can be shed. */
export const canShed = (equipment: EquipmentTypeId): boolean => EQUIPMENT_TYPES[equipment].draw > 0;

/** Why equipment is shed, in player terms. */
export function shedText(reason: ShedReason | undefined): string {
  switch (reason?.kind) {
    case "no-supply":
      return "not enough power";
    case "battery-floor":
      return reason.floor > 0 ? `battery below ${Math.round(reason.floor * 100)}%` : "battery empty";
    case "waiting-for-full-battery":
      return "waiting for full battery";
    case "bottleneck":
      return "a connection on the way is full";
    default:
      return "no power";
  }
}
