// Data: lab racks make it while powered and tended by crew, data storage holds
// it, and antennas send it to Earth. Every module carries data, with no limit
// at connections (like water: real data lines carry far more than a few racks make).
// Ground contact is constant in the prototype; contact windows come later.
import { EQUIPMENT_TYPES, RACKS_PER_CREW, type EquipmentType } from "./content";
import { crewTending } from "./jobs";
import { networksOf } from "./networks";
import { powerOf, type PowerReport } from "./power";
import { moduleById, type ModuleId, type PlacedModule, type Station } from "./station";
import { SECONDS_PER_TICK } from "./time";

const HOURS_PER_TICK = SECONDS_PER_TICK / 3600;

export function storageKey(moduleId: ModuleId, slot: number): string {
  return `${moduleId}:${slot}`;
}

export interface ModuleData {
  /** GB per hour its racks are making. */
  produced: number;
  /** Lab racks working: powered and tended. */
  racksWorking: number;
  /** Lab racks powered but with no crew to tend them. */
  racksUntended: number;
  /** GB in its running data storage. */
  stored: number;
  capacity: number;
  /** GB per hour its running antennas can send. */
  downlink: number;
}

export interface DataNetwork {
  moduleIds: ModuleId[];
  produced: number;
  downlink: number;
  /** GB per hour the antennas are sending now: their rate, or what there is to send if that's less. */
  sending: number;
  stored: number;
  capacity: number;
}

export interface DataReport {
  /** GB per hour being made across the station. */
  produced: number;
  /** GB per hour the station's antennas can send. */
  downlink: number;
  /** GB per hour the antennas are sending now: their rate, or what there is to send if that's less (#229). */
  sending: number;
  /** GB held in running data storage. */
  stored: number;
  capacity: number;
  /** GB sent to Earth so far. */
  downlinked: number;
  /** GB lost so far for want of storage or antennas. */
  lost: number;
  /** In touch with the ground. Always true in the prototype. */
  contact: boolean;
  networks: DataNetwork[];
  modules: Record<ModuleId, ModuleData>;
}

interface Store {
  key: string;
  capacity: number;
  held: number;
}

export function moduleFigures(station: Station, module: PlacedModule, power: PowerReport) {
  const running = power.modules[module.id]?.running ?? { slots: [], hardpoints: [] };
  const typeOf = (e: string | null) => (e ? (EQUIPMENT_TYPES[e as keyof typeof EQUIPMENT_TYPES] as EquipmentType) : undefined);

  let racks = 0;
  let rackRate = 0;
  const stores: Store[] = [];
  module.slots.forEach((e, i) => {
    const type = typeOf(e);
    if (!type || !running.slots[i]) return;
    if (type.dataPerHour) {
      racks++;
      rackRate = type.dataPerHour;
    }
    if (type.dataStorage) {
      const key = storageKey(module.id, i);
      stores.push({ key, capacity: type.dataStorage, held: Math.min(station.data[key] ?? 0, type.dataStorage) });
    }
  });
  const tended = Math.min(racks, crewTending(station, module) * RACKS_PER_CREW);
  const downlink = [...module.slots, ...module.hardpoints].reduce((sum, e, i) => {
    const on = i < module.slots.length ? running.slots[i] : running.hardpoints[i - module.slots.length];
    return sum + (on ? (typeOf(e)?.downlinkPerHour ?? 0) : 0);
  }, 0);
  return { produced: tended * rackRate, racksWorking: tended, racksUntended: racks - tended, stores, downlink };
}

/** Current data figures for the station. */
export function dataOf(station: Station): DataReport {
  return dataFlows(station, powerOf(station));
}

export function dataFlows(station: Station, power: PowerReport): DataReport {
  const modules: Record<ModuleId, ModuleData> = {};
  const networks = networksOf(station, "data").map((network): DataNetwork => {
    const totals = { produced: 0, downlink: 0, stored: 0, capacity: 0 };
    for (const id of network.moduleIds) {
      const module = moduleById(station, id);
      const f = moduleFigures(station, module, power);
      const stored = f.stores.reduce((sum, s) => sum + s.held, 0);
      const capacity = f.stores.reduce((sum, s) => sum + s.capacity, 0);
      modules[id] = { produced: f.produced, racksWorking: f.racksWorking, racksUntended: f.racksUntended, stored, capacity, downlink: f.downlink };
      totals.produced += f.produced;
      totals.downlink += f.downlink;
      totals.stored += stored;
      totals.capacity += capacity;
    }
    // What one tick can send, as stepData works it out, put back into GB per hour.
    const sending = Math.min(totals.downlink * HOURS_PER_TICK, totals.stored + totals.produced * HOURS_PER_TICK) / HOURS_PER_TICK;
    return { moduleIds: network.moduleIds, ...totals, sending };
  });
  const sum = (key: "produced" | "downlink" | "sending" | "stored" | "capacity") => networks.reduce((t, n) => t + n[key], 0);
  return {
    produced: sum("produced"),
    downlink: sum("downlink"),
    sending: sum("sending"),
    stored: sum("stored"),
    capacity: sum("capacity"),
    downlinked: station.downlinked,
    lost: station.dataLost,
    contact: true,
    networks,
    modules,
  };
}

/**
 * GB of each passed experiment's results sent this tick, by contract run (#220), and GB of downlink each
 * data network spent on them. Antennas send results ahead of anything else, in the order the contracts were
 * taken, from the network of the lab they wait in (or any network, if that lab has gone).
 */
export function resultsSending(station: Station, power: PowerReport, networks = networksOf(station, "data")): { byRun: Map<number, number>; byNetwork: number[] } {
  const byRun = new Map<number, number>();
  const byNetwork = networks.map(() => 0);
  const waiting = (station.campaign?.contracts ?? []).flatMap((r) =>
    r.experiment?.sending && r.contract.experiment ? [{ id: r.id, lab: r.experiment.sending.lab, left: Math.max(0, r.contract.experiment.dataGB - r.experiment.sending.sent) }] : [],
  );
  if (waiting.length === 0) return { byRun, byNetwork };
  const placed = new Set(networks.flatMap((n) => n.moduleIds));
  networks.forEach((network, i) => {
    let send = network.moduleIds.reduce((sum, id) => sum + moduleFigures(station, moduleById(station, id), power).downlink, 0) * HOURS_PER_TICK;
    for (const w of waiting) {
      if (send <= 0) break;
      if (w.left <= 0 || (placed.has(w.lab) && !network.moduleIds.includes(w.lab))) continue;
      const take = Math.min(send, w.left);
      w.left -= take;
      send -= take;
      byNetwork[i] = (byNetwork[i] ?? 0) + take;
      byRun.set(w.id, (byRun.get(w.id) ?? 0) + take);
    }
  });
  return { byRun, byNetwork };
}

/**
 * One tick of data on every network: antennas send what they can of passed experiments' results first
 * (#220), then the stored and new data, storage takes what's left, and the rest is lost.
 * Shed data storage keeps what it holds but takes and gives nothing.
 */
export function stepData(station: Station, power: PowerReport): Pick<Station, "data" | "downlinked" | "dataLost"> {
  // Start from everything held, so shed storage keeps its contents.
  const data: Record<string, number> = { ...station.data };
  let downlinked = station.downlinked;
  let dataLost = station.dataLost;

  const networks = networksOf(station, "data");
  const results = resultsSending(station, power, networks);
  networks.forEach((network, n) => {
    const stores: Store[] = [];
    let made = 0;
    let send = 0;
    for (const id of network.moduleIds) {
      const f = moduleFigures(station, moduleById(station, id), power);
      made += f.produced * HOURS_PER_TICK;
      send += f.downlink * HOURS_PER_TICK;
      stores.push(...f.stores);
    }
    const held = stores.reduce((sum, s) => sum + s.held, 0);
    const capacity = stores.reduce((sum, s) => sum + s.capacity, 0);
    const available = held + made;
    const forResults = results.byNetwork[n] ?? 0;
    const sent = Math.min(Math.max(0, send - forResults), available);
    const keep = Math.min(available - sent, capacity);
    downlinked += sent + forResults;
    dataLost += available - sent - keep;
    for (const s of stores) data[s.key] = capacity > 0 ? (keep * s.capacity) / capacity : 0;
  });

  // Forget storage that no longer exists.
  for (const key of Object.keys(data)) {
    const [id, slot] = key.split(":").map(Number);
    const module = station.modules.find((m) => m.id === id);
    const equipment = module?.slots[slot as number];
    if (!equipment || !(EQUIPMENT_TYPES[equipment] as EquipmentType).dataStorage) delete data[key];
  }
  return { data, downlinked, dataLost };
}
