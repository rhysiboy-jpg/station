// The Greenhouse (#237, rule R20): a module whose built-in grow lights grow a
// crop. While the lights run and there's water on its network, the crop grows,
// drinks a little water, makes a little oxygen and takes in some CO2. The first
// crop takes a few orbits; after that food lands in the cargo hold every orbit.
// A full orbit without power or water kills the crop, which starts again.
// Campaign only: in the sandbox the grow lights just draw power.
import { CREW, EQUIPMENT_TYPES, GREENHOUSE, MODULE_TYPES, type EquipmentType } from "./content";
import { modeFactor } from "./controlCentre";
import { networksOf } from "./networks";
import { powerOf, type PowerReport } from "./power";
import { isOffline, type ModuleId, type PlacedModule, type Station } from "./station";
import { ORBITS_PER_DAY, SECONDS_PER_TICK, TICKS_PER_ORBIT } from "./time";

/** A Greenhouse's crop: ticks it has grown since it was planted, and ticks it has gone without. */
export interface Crop {
  grown: number;
  dry: number;
}

const DAYS_PER_TICK = SECONDS_PER_TICK / 86_400;
const FIRST = GREENHOUSE.firstCropOrbits * TICKS_PER_ORBIT;

/** Food a module's crop gives each orbit once grown: the sum of its grow lights. Zero for anything but a Greenhouse. */
export function foodPerOrbitOf(m: PlacedModule): number {
  return m.slots.reduce((sum, e) => sum + ((e && (EQUIPMENT_TYPES[e] as EquipmentType).foodPerOrbit) || 0), 0);
}

const growers = (station: Station) => station.modules.filter((m) => foodPerOrbitOf(m) > 0);

/** Water in a module's tank, in kg: a tank never written to is full, as life support reads it. */
function tank(station: Station, water: Station["water"], id: ModuleId): number {
  const m = station.modules.find((x) => x.id === id);
  const capacity = m ? MODULE_TYPES[m.type].waterTank : 0;
  return Math.min(water[id] ?? capacity, capacity);
}

/** The water on a module's water network, in kg. */
function waterReaching(station: Station, moduleId: ModuleId): { members: ModuleId[]; kg: number } {
  const network = networksOf(station, "water").find((n) => n.moduleIds.includes(moduleId));
  const members = network?.moduleIds ?? [moduleId];
  return { members, kg: members.reduce((sum, id) => sum + tank(station, station.water, id), 0) };
}

/** Why a Greenhouse's crop isn't growing, in words, or undefined if it is. */
export function whyNotGrowing(station: Station, m: PlacedModule, power: PowerReport = powerOf(station)): string | undefined {
  if (m.attachment) return "it isn't hooked up yet";
  if (isOffline(station, m.id)) return "the Greenhouse is offline";
  const running = power.modules[m.id]?.running.slots ?? [];
  const lit = m.slots.some((e, i) => e && (EQUIPMENT_TYPES[e] as EquipmentType).foodPerOrbit && running[i]);
  if (!lit) return "the grow lights are off: no power, or they need a repair";
  if (waterReaching(station, m.id).kg <= 0) return "there's no water on its water network";
  return undefined;
}

/** One tick of every Greenhouse's crop: growing, harvesting into the hold, or dying after an orbit without. */
export function stepGreenhouses(station: Station, power: PowerReport): Station {
  const c = station.campaign;
  if (!c) return station;
  const houses = growers(station);
  if (houses.length === 0 && !c.crops) return station;
  const crops: Record<ModuleId, Crop> = {};
  let food = 0;
  let harvests = c.harvests ?? 0;
  const news: string[] = [];
  let water = station.water;
  let air = station.air;
  for (const m of houses) {
    const was = c.crops?.[m.id] ?? { grown: 0, dry: 0 };
    if (whyNotGrowing(station, m, power) === undefined) {
      // The crop drinks from its network's tanks, the Greenhouse's own first.
      const reach = waterReaching(station, m.id);
      let thirst = GREENHOUSE.waterPerDay * DAYS_PER_TICK;
      water = { ...water };
      for (const id of [m.id, ...reach.members.filter((x) => x !== m.id)]) {
        const held = tank(station, water, id);
        const take = Math.min(thirst, held);
        water[id] = held - take;
        thirst -= take;
      }
      const gas = air[m.id];
      if (gas) {
        air = { ...air, [m.id]: { ...gas, o2: gas.o2 + GREENHOUSE.oxygenPerDay * DAYS_PER_TICK, co2: Math.max(0, gas.co2 - GREENHOUSE.co2PerDay * DAYS_PER_TICK) } };
      }
      const grown = was.grown + 1;
      if (grown >= FIRST && (grown - FIRST) % TICKS_PER_ORBIT === 0) {
        // Boost or Economy through a Control centre (#240).
        food += foodPerOrbitOf(m) * (m.slots[0] ? modeFactor(station, m, m.slots[0], "output") : 1);
        if (harvests === 0) news.push(`First harvest: the Greenhouse's crop is grown. From now on it puts ${foodPerOrbitOf(m)} kg of food in the hold every orbit, enough for about 2 crew.`);
        harvests += 1;
      }
      crops[m.id] = { grown, dry: 0 };
    } else {
      const dry = was.dry + 1;
      if (was.grown > 0 && dry >= GREENHOUSE.dieAfterOrbits * TICKS_PER_ORBIT) {
        news.push(`The Greenhouse's crop died after an orbit without power or water. A new one is planted: it takes ${GREENHOUSE.firstCropOrbits} orbits to grow.`);
        crops[m.id] = { grown: 0, dry: 0 };
      } else crops[m.id] = { grown: was.grown, dry };
    }
  }
  return {
    ...station,
    water,
    air,
    campaign: {
      ...c,
      crops,
      ...(harvests > 0 ? { harvests } : {}),
      cargo: food > 0 ? { ...c.cargo, food: c.cargo.food + food } : c.cargo,
      news: news.length > 0 ? [...c.news, ...news.map((text) => ({ tick: station.tick, text, change: 0 }))] : c.news,
    },
  };
}

/** A Greenhouse as the inspector shows it (#237). */
/** How many crew this much food an orbit feeds. */
export const crewFed = (kgPerOrbit: number): number => (kgPerOrbit * ORBITS_PER_DAY) / CREW.foodPerDay;

export interface CropReading {
  /** Growing its first crop, giving food every orbit, or stopped (and why). */
  state: "growing" | "harvesting" | "stopped";
  why?: string;
  /** Orbits until its next food, while it grows. */
  orbitsToFood: number;
  /** Food each orbit once grown, in kg. */
  foodPerOrbit: number;
  /** How far the first crop has grown, 0 to 1. */
  progress: number;
  /** Orbits left before a stopped crop dies; none if it has nothing to lose. */
  orbitsToDie?: number;
}

export function cropReading(station: Station, moduleId: ModuleId): CropReading | undefined {
  const m = station.modules.find((x) => x.id === moduleId);
  if (!m || !station.campaign || foodPerOrbitOf(m) === 0) return undefined;
  const crop = station.campaign.crops?.[m.id] ?? { grown: 0, dry: 0 };
  const why = whyNotGrowing(station, m);
  const ripe = crop.grown >= FIRST;
  const toFood = ripe ? TICKS_PER_ORBIT - ((crop.grown - FIRST) % TICKS_PER_ORBIT) : FIRST - crop.grown;
  return {
    state: why ? "stopped" : ripe ? "harvesting" : "growing",
    ...(why ? { why } : {}),
    orbitsToFood: toFood / TICKS_PER_ORBIT,
    foodPerOrbit: foodPerOrbitOf(m),
    progress: Math.min(1, crop.grown / FIRST),
    ...(why && crop.grown > 0 ? { orbitsToDie: Math.max(0, GREENHOUSE.dieAfterOrbits * TICKS_PER_ORBIT - crop.dry) / TICKS_PER_ORBIT } : {}),
  };
}
