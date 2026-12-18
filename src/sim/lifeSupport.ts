// Crew and life support: each pressurised module has its own air, mixed slowly
// with its neighbours by fans; water is held in tanks shared across each water
// network. Equipment only works while power says it is running (ADR 0004).
import { modeFactor } from "./controlCentre";
import { remembered } from "./memo";
import {
  CREW,
  EQUIPMENT_TYPES,
  FIRE,
  MODULE_TYPES,
  NOMINAL_O2_KPA,
  SMOKE,
  WATER_PER_KG_OXYGEN,
  type EquipmentType,
} from "./content";
import { networksOf } from "./networks";
import { pressureOf } from "./leaks";
import { fireIn } from "./fire";
import { connectionsFor } from "./placement";
import type { PowerReport } from "./power";
import {
  bedsOf,
  crewOf,
  peopleOf,
  visitorsOf,
  isOffline,
  moduleById,
  offlineCutsNetworks,
  type Air,
  type ModuleId,
  type PlacedModule,
  type Station,
} from "./station";
import { SECONDS_PER_TICK } from "./time";

const DAYS_PER_TICK = SECONDS_PER_TICK / 86_400;

// Ideal gas at cabin temperature (21 °C): partial pressure per kg/m³ of each gas.
const RT_KJ = (8.314 * 294.15) / 1000;
const KPA_PER_DENSITY = { o2: RT_KJ / 0.032, co2: RT_KJ / 0.044 };

export interface ModuleAir {
  crew: number;
  /** Oxygen partial pressure, in kPa. */
  o2: number;
  /** CO2 partial pressure, in kPa. */
  co2: number;
  /** Air pressure, in kPa (#155). */
  pressure: number;
  /** Smoke from a Fire (#165), in g per m³. */
  smoke: number;
}

export interface WaterNetwork {
  moduleIds: ModuleId[];
  /** kg in its tanks. */
  stored: number;
  capacity: number;
}

export interface LifeSupportReport {
  crew: number;
  /** Visitors aboard (#147): not crew, but they breathe, eat and drink. */
  visitors: number;
  beds: number;
  /** Air in each pressurised module. */
  modules: Record<ModuleId, ModuleAir>;
  /** kg of oxygen in the air across every pressurised module. */
  oxygen: number;
  water: { stored: number; capacity: number; networks: WaterNetwork[] };
}

const volumeOf = (module: PlacedModule) => MODULE_TYPES[module.type].volume;

function freshAir(volume: number): Air {
  return { o2: (NOMINAL_O2_KPA / KPA_PER_DENSITY.o2) * volume, co2: 0 };
}

function airOf(station: Station, module: PlacedModule): Air {
  return station.air[module.id] ?? freshAir(volumeOf(module));
}

function tankOf(station: Station, module: PlacedModule): number {
  const capacity = MODULE_TYPES[module.type].waterTank;
  return Math.min(station.water[module.id] ?? capacity, capacity);
}

/** Running equipment in a module, by power's verdict. */
/** What a running piece makes, scaled by its module's Control centre setting (#240). */
function runningOutputs(station: Station, module: PlacedModule, power: PowerReport): { e: EquipmentType; k: number }[] {
  const running = power.modules[module.id]?.running.slots ?? [];
  return module.slots.flatMap((e, i) => (e && running[i] ? [{ e: EQUIPMENT_TYPES[e] as EquipmentType, k: modeFactor(station, module, e, "output") }] : []));
}

/** Air and water in every module and network. Worked out once per station value. */
export const lifeSupportOf: (station: Station) => LifeSupportReport = remembered((station: Station) => lifeSupportReport(station));

function lifeSupportReport(station: Station): LifeSupportReport {
  const modules: Record<ModuleId, ModuleAir> = {};
  let oxygen = 0;
  for (const module of station.modules) {
    const volume = volumeOf(module);
    if (!MODULE_TYPES[module.type].pressurised || volume === 0) continue;
    const air = airOf(station, module);
    oxygen += air.o2;
    modules[module.id] = {
      crew: module.crew,
      o2: (air.o2 / volume) * KPA_PER_DENSITY.o2,
      co2: (air.co2 / volume) * KPA_PER_DENSITY.co2,
      pressure: pressureOf(station, module.id),
      smoke: ((air.smoke ?? 0) / volume) * 1000,
    };
  }
  const networks = networksOf(station, "water").map((network): WaterNetwork => {
    const members = network.moduleIds.map((id) => moduleById(station, id));
    return {
      moduleIds: network.moduleIds,
      stored: members.reduce((sum, m) => sum + tankOf(station, m), 0),
      capacity: members.reduce((sum, m) => sum + MODULE_TYPES[m.type].waterTank, 0),
    };
  });
  return {
    crew: crewOf(station.modules),
    visitors: visitorsOf(station.modules),
    beds: bedsOf(station.modules),
    modules,
    oxygen,
    water: {
      stored: networks.reduce((sum, n) => sum + n.stored, 0),
      capacity: networks.reduce((sum, n) => sum + n.capacity, 0),
      networks,
    },
  };
}

/** One tick of breathing, drinking, life support equipment and air mixing. */
/**
 * Shares what a water network holds across its tanks by size. On Standard an offline module stays on the network,
 * so its crew-mates can still drink from its tank, but the tank is never refilled while offline (#215): it keeps at
 * most what it held, and what is left goes to the online tanks.
 */
function shareWater(station: Station, members: PlacedModule[], stored: number, capacity: number, water: Record<ModuleId, number>): void {
  const tanks = members.filter((m) => MODULE_TYPES[m.type].waterTank > 0);
  const offline = tanks.filter((m) => isOffline(station, m.id));
  const online = tanks.filter((m) => !isOffline(station, m.id));
  let left = stored;
  const kept = new Map<ModuleId, number>();
  for (const m of offline) {
    const share = capacity > 0 ? (stored * MODULE_TYPES[m.type].waterTank) / capacity : 0;
    kept.set(m.id, Math.min(tankOf(station, m), share));
    left -= kept.get(m.id) ?? 0;
  }
  const room = online.reduce((sum, m) => sum + MODULE_TYPES[m.type].waterTank, 0);
  const poured = Math.min(left, room);
  for (const m of online) water[m.id] = room > 0 ? (poured * MODULE_TYPES[m.type].waterTank) / room : 0;
  // What the online tanks can't take stays in the offline ones, up to what they held.
  left -= poured;
  for (const m of offline) {
    const held = kept.get(m.id) ?? 0;
    const back = Math.min(left, tankOf(station, m) - held);
    water[m.id] = held + back;
    left -= back;
  }
}

export function stepLifeSupport(station: Station, power: PowerReport): Pick<Station, "air" | "water"> {
  const air: Record<ModuleId, Air> = {};
  const pressurised = station.modules.filter((m) => MODULE_TYPES[m.type].pressurised && volumeOf(m) > 0);
  for (const m of pressurised) air[m.id] = { ...airOf(station, m) };

  // Crew and visitors breathe.
  for (const m of pressurised) {
    const gas = air[m.id] as Air;
    const people = m.crew + (m.visitors ?? 0);
    gas.o2 = Math.max(0, gas.o2 - people * CREW.oxygenPerDay * DAYS_PER_TICK);
    gas.co2 += people * CREW.co2PerDay * DAYS_PER_TICK;
    // A fire (#165) burns oxygen and makes smoke.
    const fire = station.fires.length > 0 ? fireIn(station, m.id) : undefined;
    if (fire) {
      gas.o2 = Math.max(0, gas.o2 - FIRE[fire.size].oxygenPerDay * DAYS_PER_TICK);
      gas.smoke = (gas.smoke ?? 0) + FIRE[fire.size].smokePerDay * DAYS_PER_TICK;
    }
  }

  // Each water network: the oxygen generator splits water, crew drink, the recycler wins some back.
  // Tanks outside every network (offline, on hard difficulty) keep what they hold.
  const water: Record<ModuleId, number> = {};
  for (const m of station.modules) {
    const held = station.water[m.id];
    if (isOffline(station, m.id) && held !== undefined) water[m.id] = held;
  }
  for (const network of networksOf(station, "water")) {
    const members = network.moduleIds.map((id) => moduleById(station, id));
    const capacity = members.reduce((sum, m) => sum + MODULE_TYPES[m.type].waterTank, 0);
    let stored = members.reduce((sum, m) => sum + tankOf(station, m), 0);
    let treatable = 0;
    let recovery = 0;

    for (const m of members) {
      const gas = air[m.id];
      for (const { e, k } of runningOutputs(station, m, power)) {
        if (gas && e.oxygenPerDay) {
          const shortfall = Math.max(0, freshAir(volumeOf(m)).o2 - gas.o2);
          const made = Math.min(e.oxygenPerDay * k * DAYS_PER_TICK, shortfall, stored / WATER_PER_KG_OXYGEN);
          gas.o2 += made;
          stored -= made * WATER_PER_KG_OXYGEN;
        }
        if (gas && e.co2PerDay) {
          gas.co2 -= Math.min(e.co2PerDay * k * DAYS_PER_TICK, gas.co2);
          // The scrubber clears smoke too, slowly (#165).
          if (gas.smoke) gas.smoke -= Math.min(SMOKE.scrubPerDay * DAYS_PER_TICK, gas.smoke);
        }
        if (e.waterPerDay && e.recovery) {
          // Several recyclers on one network pool their throughput at their mean recovery.
          recovery = (recovery * treatable + e.recovery * e.waterPerDay * k) / (treatable + e.waterPerDay * k);
          treatable += e.waterPerDay * k;
        }
      }
    }

    const wanted = peopleOf(members) * CREW.waterPerDay * DAYS_PER_TICK;
    const drunk = Math.min(stored, wanted);
    stored -= drunk;
    stored = Math.min(capacity, stored + recovery * Math.min(drunk, treatable * DAYS_PER_TICK));

    shareWater(station, members, stored, capacity, water);
  }

  // On Hard an offline module is on no air network, so no scrubber reaches it: once its fire is out, its smoke
  // settles at the scrubber's rate, so it can recover (#215).
  if (offlineCutsNetworks(station)) {
    for (const m of pressurised) {
      const gas = air[m.id] as Air;
      if (gas.smoke && isOffline(station, m.id) && !fireIn(station, m.id)) gas.smoke -= Math.min(SMOKE.scrubPerDay * DAYS_PER_TICK, gas.smoke);
    }
  }

  // Fans swap a little air across each connection between pressurised modules,
  // all computed from the same snapshot so the order of connections doesn't matter.
  const cut = offlineCutsNetworks(station);
  const deltas = new Map<ModuleId, Required<Air>>(pressurised.map((m) => [m.id, { o2: 0, co2: 0, smoke: 0 }]));
  const volumes = new Map(pressurised.map((m) => [m.id, volumeOf(m)]));
  for (const { a, b } of connectionsFor(station, "air")) {
    const airA = air[a.moduleId];
    const airB = air[b.moduleId];
    if (!airA || !airB) continue;
    if (cut && (isOffline(station, a.moduleId) || isOffline(station, b.moduleId))) continue;
    // Fans move the slower of the two modules' rates (the connection's air capacity).
    const ma = moduleById(station, a.moduleId);
    const mb = moduleById(station, b.moduleId);
    const exchanged = Math.min(MODULE_TYPES[ma.type].capacity.air, MODULE_TYPES[mb.type].capacity.air) * SECONDS_PER_TICK;
    const va = volumes.get(a.moduleId) as number;
    const vb = volumes.get(b.moduleId) as number;
    for (const gas of ["o2", "co2", "smoke"] as const) {
      const flow = exchanged * ((airA[gas] ?? 0) / va - (airB[gas] ?? 0) / vb);
      if (flow === 0) continue;
      (deltas.get(a.moduleId) as Required<Air>)[gas] -= flow;
      (deltas.get(b.moduleId) as Required<Air>)[gas] += flow;
    }
  }
  for (const [id, delta] of deltas) {
    const gas = air[id] as Air;
    gas.o2 = Math.max(0, gas.o2 + delta.o2);
    gas.co2 = Math.max(0, gas.co2 + delta.co2);
    // Smoke is kept only while there is some.
    const smoke = (gas.smoke ?? 0) + delta.smoke;
    if (smoke > 1e-9) gas.smoke = smoke;
    else delete gas.smoke;
  }

  return { air, water };
}
