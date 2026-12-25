// Readers the view draws from, kept in the core so they can be tested there:
// how long until the batteries shed the next tier, how far along each timed
// wait on a module is (docking, hook-up, unloading, a rotation's handover),
// and the part readout: whatever is at a grid cell, described in words.
import { spinUpProgress } from "./centrifuge";
import { isDamaged } from "./debris";
import { BATTERY_FLOORS, DOCKING_TICKS, EQUIPMENT_TYPES, HANDOVER_TICKS, MODULE_TYPES, NOMINAL_TEMPERATURE, ORBITS, type EquipmentType, type Priority } from "./content";
import { cellsOfPiece, hardpointsOf } from "./equipment";
import { portsOf, type GridCell } from "./geometry";
import { APPROACH_CELLS, moduleOn } from "./approach";
import { lifeSupportOf } from "./lifeSupport";
import { cutOffFromAirOf } from "./networks";
import { sealedOff } from "./hatches";
import { pressureOf } from "./leaks";
import { connectionsOf, hatchKey } from "./placement";
import { powerOf, type PowerReport } from "./power";
import { isOffline, type ModuleId, type Station } from "./station";
import { SECONDS_PER_TICK } from "./time";
import type { Side } from "./content";

/** When the batteries, draining at the current rate, fall to the next shedding floor, and which tier goes. */
export function timeToShed(power: PowerReport): { ticks: number; priority: Priority } | null {
  if (power.balance >= 0 || power.capacity <= 0) return null;
  const charge = power.stored / power.capacity;
  const next = (Object.entries(BATTERY_FLOORS) as [string, number][])
    .map(([p, floor]) => ({ priority: Number(p) as Priority, floor }))
    .filter((f) => f.floor < charge)
    .sort((a, b) => b.floor - a.floor)[0];
  if (!next) return null;
  const kwh = power.stored - next.floor * power.capacity;
  return { ticks: Math.ceil(((kwh / -power.balance) * 3600) / SECONDS_PER_TICK), priority: next.priority };
}

/** Something timed happening to a module, and how far along it is. */
export interface ModuleWait {
  moduleId: ModuleId;
  kind: "docking" | "hook-up" | "unloading" | "handover" | "spin-up";
  /** 0 to 1. */
  progress: number;
  /** Ticks left: of time for docking and a handover, of crew work for a hook-up or unloading. */
  ticksLeft: number;
}

/** Every module's timed wait, if it has one. */
export function moduleWaitsOf(station: Station): ModuleWait[] {
  const waits: ModuleWait[] = [];
  const c = station.campaign;
  for (const m of station.modules) {
    if (m.attachment?.stage === "docking") {
      const left = Math.max(0, m.attachment.until - station.tick);
      const length = m.attachment.ticks ?? DOCKING_TICKS;
      waits.push({ moduleId: m.id, kind: "docking", progress: Math.min(1, Math.max(0, 1 - left / length)), ticksLeft: left });
      continue;
    }
    const job = c?.jobs.find((j) => j.moduleId === m.id && (j.kind === "hook-up" || j.kind === "unload"));
    if (job) {
      waits.push({ moduleId: m.id, kind: job.kind === "unload" ? "unloading" : "hook-up", progress: job.progress / job.duration, ticksLeft: job.duration - job.progress });
      continue;
    }
    // A Centrifuge ring spinning up (#255): not a warning, just a wait.
    if (m.spinUntil !== undefined) {
      waits.push({ moduleId: m.id, kind: "spin-up", progress: spinUpProgress(station, m), ticksLeft: Math.max(0, m.spinUntil - station.tick) });
      continue;
    }
    const rotation = c?.decisions.find((d) => d.newVehicleId === m.id && d.rotation)?.rotation;
    if (rotation) {
      const left = Math.max(0, rotation.handoverUntil - station.tick);
      waits.push({ moduleId: m.id, kind: "handover", progress: 1 - left / HANDOVER_TICKS, ticksLeft: left });
    }
  }
  return waits;
}

/** A line of a part readout, tagged with the network it's about, so an overlay can lead with its own. */
export interface ReadoutLine {
  text: string;
  net?: "power" | "heat" | "air" | "water" | "data";
}

/** What's at a place on the grid, in words. */
export interface PartReadout {
  kind: "module" | "port" | "equipment";
  title: string;
  lines: ReadoutLine[];
}

const nameOf = (station: Station, id: ModuleId) => {
  const m = station.modules.find((x) => x.id === id);
  return m ? MODULE_TYPES[m.type].name.toLowerCase() : "module";
};

const kw = (n: number) => `${n.toFixed(1)} kW`;

/**
 * The part at a grid cell: with a side, the port on that edge of the cell if
 * there is one; otherwise the module covering the cell, or the external
 * equipment hanging in it. Null for empty space.
 */
export function partReadout(station: Station, cell: GridCell, side?: Side): PartReadout | null {
  const at = (c: GridCell) => c.x === cell.x && c.y === cell.y;
  const module = moduleOn(station.modules, cell);

  if (module && side) {
    const port = portsOf(module).find((p) => at(p) && p.side === side);
    if (port) {
      const key = `${port.x},${port.y},${port.side}`;
      const link = connectionsOf(station).find(({ a, b }) => [a, b].some((e) => `${e.port.x},${e.port.y},${e.port.side}` === key));
      const other = link && (link.a.moduleId === module.id ? link.b.moduleId : link.a.moduleId);
      // A closed hatch (#154), a docking port's included (#225): the player closed it, so say so.
      const shut = link !== undefined && station.closedHatches.includes(hatchKey(link));
      if (port.kind === "docking") {
        return {
          kind: "port",
          title: other === undefined ? "Docking port · free" : shut ? "Docking port · hatch closed" : "Docking port",
          lines: [
            { text: other === undefined ? `Kept for spacecraft: a cargo ship or escape vehicle can dock here. The ${APPROACH_CELLS} cells straight out from it stay clear.` : `Joined to the ${nameOf(station, other)}.` },
            ...(shut ? [{ text: "Closed: no crew or air pass. Click it to open." }] : []),
          ],
        };
      }
      if (other === undefined) return { kind: "port", title: "Module port · free", lines: [{ text: "A module can join here." }] };
      const otherModule = station.modules.find((m) => m.id === other);
      const hatch = MODULE_TYPES[module.type].pressurised && otherModule !== undefined && MODULE_TYPES[otherModule.type].pressurised;
      return {
        kind: "port",
        title: hatch ? (shut ? "Hatch · closed" : "Hatch") : "Truss joint",
        lines: [
          { text: `${MODULE_TYPES[module.type].name} to ${nameOf(station, other)}.` },
          {
            text: !hatch
              ? "Carries power, heat and data: no crew or air."
              : shut
                ? "Closed: no crew or air pass; power, heat and data still do. Click it to open."
                : "Carries crew, air, power, heat and data.",
          },
        ],
      };
    }
  }

  if (module) {
    const type = MODULE_TYPES[module.type];
    const power = powerOf(station).modules[module.id];
    const air = lifeSupportOf(station).modules[module.id];
    const lines: ReadoutLine[] = [{ text: `${(station.temperature[module.id] ?? NOMINAL_TEMPERATURE).toFixed(1)} °C`, net: "heat" }];
    if (power) lines.push({ text: `Uses ${kw(power.draw)}${power.production > 0 ? `, makes ${kw(power.production)}` : ""}${power.capacity > 0 ? ` · battery ${power.stored.toFixed(2)} / ${power.capacity} kWh` : ""}`, net: "power" });
    if (type.pressurised) lines.push({ text: `Crew ${module.crew} / ${type.maxCrew}`, net: "air" });
    if (air) lines.push({ text: `O₂ ${air.o2.toFixed(1)} kPa · CO₂ ${air.co2.toFixed(2)} kPa · pressure ${pressureOf(station, module.id).toFixed(1)} kPa`, net: "air" });
    if (sealedOff(station, module.id)) lines.push({ text: "Sealed off from the station's air by a closed hatch.", net: "air" });
    else if (cutOffFromAirOf(station).includes(module.id)) lines.push({ text: "Cut off from the station's air: joined only through truss.", net: "air" });
    if (type.waterTank > 0) lines.push({ text: `Water tank ${(station.water[module.id] ?? type.waterTank).toFixed(1)} / ${type.waterTank} kg`, net: "water" });
    if (module.attachment) lines.unshift({ text: module.attachment.stage === "docking" ? "Docking: joined to nothing yet." : "Waiting for its hook-up: only air passes." });
    return { kind: "module", title: type.name, lines };
  }

  for (const m of station.modules) {
    const hardpoint = hardpointsOf(station, m).find((h) => h.equipment && cellsOfPiece(m, h.index, h.equipment).some(at));
    if (!hardpoint?.equipment) continue;
    const type: EquipmentType = EQUIPMENT_TYPES[hardpoint.equipment];
    const running = powerOf(station).modules[m.id]?.running.hardpoints[hardpoint.index] ?? false;
    const lines: ReadoutLine[] = [{ text: `On the ${MODULE_TYPES[m.type].name.toLowerCase()}.` }];
    if (type.solar) lines.push({ text: `Makes up to ${kw(type.solar)} in sunlight.`, net: "power" });
    if (type.rejects) lines.push({ text: `Rejects up to ${kw(type.rejects * ORBITS[station.orbit].radiators)} of heat.`, net: "heat" });
    if (type.downlinkPerHour) lines.push({ text: `Sends up to ${type.downlinkPerHour} GB/h to Earth.`, net: "data" });
    if (type.shields) lines.push({ text: `Stops ${Math.round(type.shields * 100)}% of debris strikes on this face from doing damage.` });
    if (type.answersDisinformation) lines.push({ text: "Answers Disinformation: while it works, Disinformation drains no public interest." });
    if (isDamaged(station, m.id, hardpoint.index)) {
      // Damaged by a debris strike (#158) or a failure (#164): it does nothing, so no running line.
      lines.push({ text: "Damaged: does nothing until crew repair it on a spacewalk." });
      return { kind: "equipment", title: type.name, lines };
    }
    // Off for its module's sake (#227): Shed means the power ran short, which isn't why.
    const off = isOffline(station, m.id) ? "Off: its module is offline." : m.attachment ? "Off: its module is waiting for its hook-up." : "Shed: not running";
    if (type.draw > 0) lines.push({ text: running ? `Running · draws ${kw(type.draw)}` : off, net: "power" });
    return { kind: "equipment", title: type.name, lines };
  }
  return null;
}
