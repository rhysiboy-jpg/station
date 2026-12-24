// Wear (#164, rule R8), from chapter 4: running equipment wears, and past
// half worn it can fail, becoming Damaged until a Repair. A Service clears
// wear before then. Failures are rolled on a seeded generator of their own,
// so contracts and debris don't shift them. Never in the sandbox or challenges,
// and never before chapter 4: wear only runs once the campaign has a failure state.
import { modeFactor } from "./controlCentre";
import { BURST, CAMPAIGN_ECONOMY, DIFFICULTIES, EQUIPMENT_TYPES, FIRE, MODULE_TYPES, NOMINAL_TEMPERATURE, WEAR, type EquipmentType, type EquipmentTypeId } from "./content";
import { isDamaged } from "./debris";
import { equipmentName, fittedOn, mountKey, parseMountKey, type MountRef } from "./equipment";
import type { PowerReport } from "./power";
import { nextRandom } from "./random";
import { cutOffFromAirOf } from "./networks";
import { isOffline, type ModuleId, type Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

/** The failure generator's state (#164), and how many services crew have done. */
export interface FailureState {
  random: number;
  serviced: number;
  /** Fires put out with extinguishers (#165). */
  firesOut: number;
  /** When chapter 4's first fire breaks out (#167); gone once it has. */
  firstFireAt?: number;
  /** Chapter 4's first fire: burning, then out. Paced failures and bursts wait until it's out. */
  firstFire?: "burning" | "out";
}

export const newFailures = (seed: number): FailureState => ({ random: (seed ^ 0x27d4eb2f) >>> 0, serviced: 0, firesOut: 0 });

/** Whether a kind of equipment wears: everything but Shielding, which is passive (R8). */
export const wears = (id: EquipmentTypeId): boolean => (EQUIPMENT_TYPES[id] as EquipmentType).shields === undefined;

/** A piece's wear, 0 to 1. */
export const wearOf = (station: Station, moduleId: ModuleId, mount: MountRef): number => station.wear[mountKey(moduleId, mount)] ?? 0;

/** The chance a piece this worn fails within an orbit: none below half worn, climbing to `WEAR.failuresPerOrbit` at full wear. */
export function failureChancePerOrbit(wear: number, scale = 1): number {
  if (wear < WEAR.safeBelow) return 0;
  return (scale * WEAR.failuresPerOrbit * (Math.min(1, wear) - WEAR.safeBelow)) / (1 - WEAR.safeBelow);
}

/** The chance a battery bursts within an orbit (#166): rare, likelier as it wears and as its module heats up. */
export function burstChancePerOrbit(wear: number, celsius: number, scale = 1): number {
  return scale * (BURST.perOrbit + BURST.wornPerOrbit * Math.min(1, wear) + BURST.hotPerDegree * Math.max(0, celsius - BURST.hotAbove));
}

export interface WornPiece {
  moduleId: ModuleId;
  mount: MountRef;
  equipment: EquipmentTypeId;
  wear: number;
  damaged: boolean;
}

/** Every fitted piece that wears, with its wear, in module then slot-then-hardpoint order. */
export function wornPieces(station: Station): WornPiece[] {
  return station.modules.flatMap((m) => {
    const pieces = (list: (EquipmentTypeId | null)[], kind: MountRef["kind"]): WornPiece[] =>
      list.flatMap((equipment, index) => {
        if (!equipment || !wears(equipment)) return [];
        const mount = { kind, index } as MountRef;
        return [{ moduleId: m.id, mount, equipment, wear: wearOf(station, m.id, mount), damaged: isDamaged(station, m.id, index, kind) }];
      });
    return [...pieces(m.slots, "slot"), ...pieces(m.hardpoints, "hardpoint")];
  });
}

/** Whether wear is running in this campaign: from chapter 4 (#164). */
export const wearRuns = (station: Station): boolean => station.campaign?.failures !== undefined;

export interface PieceWear {
  /** 0 to 1. */
  wear: number;
  /** Worn enough that it may fail: due for service. */
  due: boolean;
}

/** How worn a fitted piece is, or null before chapter 4 and for a piece that never wears. */
export function pieceWear(station: Station, moduleId: ModuleId, mount: MountRef, equipment: EquipmentTypeId): PieceWear | null {
  if (!wearRuns(station) || (EQUIPMENT_TYPES[equipment] as EquipmentType).shields !== undefined) return null;
  const wear = wearOf(station, moduleId, mount);
  return { wear, due: wear >= WEAR.safeBelow };
}

/** What's due for service: past half worn and not already damaged, most worn first. */
export function dueForService(station: Station): WornPiece[] {
  if (!wearRuns(station)) return [];
  return wornPieces(station)
    .filter((p) => !p.damaged && p.wear >= WEAR.safeBelow)
    .sort((a, b) => b.wear - a.wear || a.moduleId - b.moduleId);
}

/** Each module's most worn piece's wear, for the Wear overlay. Modules with nothing that wears are absent. */
export function moduleWear(station: Station): Record<ModuleId, number> {
  const worst: Record<ModuleId, number> = {};
  for (const p of wornPieces(station)) worst[p.moduleId] = Math.max(worst[p.moduleId] ?? 0, p.damaged ? 1 : p.wear);
  return worst;
}

/** Whether paced failures and bursts are held off: from the first fire's scheduling until it's out (#167). */
const held = (f: FailureState): boolean => f.firstFireAt !== undefined || f.firstFire === "burning";

/**
 * Where chapter 4's first fire breaks out (#167): a worn piece of internal
 * equipment that draws power, never a battery, in a pressurised module that
 * crew can reach through open air, a crewed one first; picked by the failure
 * generator. Undefined if the station has none.
 */
function firstFirePiece(station: Station, value: number): { moduleId: ModuleId; index: number } | undefined {
  const cut = cutOffFromAirOf(station);
  const candidates = station.modules.flatMap((m) => {
    if (!MODULE_TYPES[m.type].pressurised || m.attachment || cut.includes(m.id) || isOffline(station, m.id)) return [];
    return m.slots.flatMap((e, index) =>
      e && wears(e) && EQUIPMENT_TYPES[e].draw > 0 && !(EQUIPMENT_TYPES[e] as { storage?: number }).storage && !isDamaged(station, m.id, index, "slot")
        ? [{ moduleId: m.id, index, crewed: m.crew > 0 }]
        : [],
    );
  });
  const crewed = candidates.filter((c) => c.crewed);
  const pool = crewed.length > 0 ? crewed : candidates;
  return pool[Math.floor(value * pool.length)];
}

/** Wear starts (#164): every piece already fitted gets a seeded starting wear, and failures can come. */
export function startWear(station: Station, firstFireOrbits?: number): Station {
  const c = station.campaign;
  if (!c || c.failures) return station;
  let failures = newFailures(c.seed);
  const wear: Record<string, number> = {};
  const { min, max } = WEAR.startingWear;
  for (const p of wornPieces(station)) {
    const r = nextRandom(failures.random);
    failures = { ...failures, random: r.state };
    wear[mountKey(p.moduleId, p.mount)] = Math.round((min + (max - min) * r.value) * 100) / 100;
  }
  if (firstFireOrbits !== undefined) failures = { ...failures, firstFireAt: station.tick + firstFireOrbits * TICKS_PER_ORBIT };
  return { ...station, wear, campaign: { ...c, failures } };
}

/** Chapter 4's first fire (#167): breaks out when due, and is news when it's out. */
function stepFirstFire(station: Station): Station {
  const c = station.campaign;
  const f = c?.failures;
  if (!c || !f) return station;
  const say = (s: Station, text: string, failures: FailureState): Station => {
    const sc = s.campaign as NonNullable<Station["campaign"]>;
    return { ...s, campaign: { ...sc, failures, news: [...sc.news, { tick: station.tick, text, change: 0 }].slice(-CAMPAIGN_ECONOMY.newsKept) } };
  };
  if (f.firstFireAt !== undefined && station.tick >= f.firstFireAt) {
    const { firstFireAt: _due, ...rest } = f;
    const r = nextRandom(f.random);
    const at = firstFirePiece(station, r.value);
    if (!at) return say(station, "Mission control: wear is building up aboard. Service what's due before it fails.", { ...rest, random: r.state, firstFire: "out" });
    const module = station.modules.find((m) => m.id === at.moduleId) as Station["modules"][number];
    const key = mountKey(at.moduleId, { kind: "slot", index: at.index });
    const where = MODULE_TYPES[module.type].name.toLowerCase();
    const name = equipmentName(module.slots[at.index] as EquipmentTypeId);
    return say(
      {
        ...station,
        wear: { ...station.wear, [key]: 1 },
        damaged: [...station.damaged, key],
        fires: [...station.fires.filter((x) => x.moduleId !== at.moduleId), { moduleId: at.moduleId, size: "small", since: station.tick }],
      },
      `Fire! The worn ${name} in the ${where} has failed and set it alight. Fight it with an extinguisher before it grows, or seal it off.`,
      { ...rest, random: r.state, firstFire: "burning" },
    );
  }
  if (f.firstFire === "burning" && station.fires.length === 0) {
    return say(station, "Mission control: the fire is out. Well done. From here on, worn equipment can fail at any time: service it before it does.", { ...f, firstFire: "out" });
  }
  return station;
}

/** Wear on mounts that no longer hold equipment is forgotten: a new piece arrives with none. */
export function tidyWear(station: Station): Station {
  const keys = Object.keys(station.wear);
  if (keys.length === 0) return station;
  const kept = keys.filter((key) => {
    const at = parseMountKey(key);
    const module = at && station.modules.find((m) => m.id === at.moduleId);
    return module ? fittedOn(module, (at as NonNullable<typeof at>).mount) !== null : false;
  });
  if (kept.length === keys.length) return station;
  return { ...station, wear: Object.fromEntries(kept.map((k) => [k, station.wear[k] as number])) };
}

const PER_TICK = 1 / (WEAR.orbitsToWearOut * TICKS_PER_ORBIT);

/**
 * One tick of wear and failures, from chapter 4: each running piece wears;
 * past half worn, each rolls for a failure. A failure leaves it Damaged, and is news.
 */
export function stepWear(station: Station, power: PowerReport): Station {
  const tidied = stepFirstFire(tidyWear(station));
  const c = tidied.campaign;
  if (!c?.failures) return tidied;
  const holding = held(c.failures);
  let random = c.failures.random;
  const wear = { ...tidied.wear };
  const damaged = [...tidied.damaged];
  const fires = [...tidied.fires];
  const news: string[] = [];
  for (const module of tidied.modules) {
    if (isOffline(tidied, module.id)) continue;
    const running = power.modules[module.id]?.running;
    if (!running) continue;
    const each = (list: (EquipmentTypeId | null)[], kind: MountRef["kind"], on: boolean[]) => {
      list.forEach((equipment, index) => {
        if (!equipment || !wears(equipment) || !on[index]) return;
        const key = mountKey(module.id, { kind, index });
        if (damaged.includes(key)) return;
        // Boost wears it faster, Economy slower (#240).
        const now = Math.min(1, (wear[key] ?? 0) + PER_TICK * modeFactor(tidied, module, equipment, "wear") * ((EQUIPMENT_TYPES[equipment] as EquipmentType).wearRate ?? 1));
        wear[key] = now;
        // A battery can Burst (#166): damaged, and a fire in its module.
        if (holding) return;
        if ((EQUIPMENT_TYPES[equipment] as { storage?: number }).storage) {
          const b = nextRandom(random);
          random = b.state;
          if (b.value < burstChancePerOrbit(now, tidied.temperature[module.id] ?? NOMINAL_TEMPERATURE, DIFFICULTIES[tidied.difficulty].bursts) / TICKS_PER_ORBIT) {
            damaged.push(key);
            const where = MODULE_TYPES[module.type].name.toLowerCase();
            news.push(`A battery in the ${where} has burst. It's damaged, and does nothing until crew repair it.`);
            if (MODULE_TYPES[module.type].pressurised && !fires.some((f) => f.moduleId === module.id)) {
              fires.push({ moduleId: module.id, size: "small", since: tidied.tick });
              news.push(`Fire! The burst battery has set the ${where} alight. Fight it with extinguishers, or seal it off.`);
            }
            return;
          }
        }
        const chance = failureChancePerOrbit(now, DIFFICULTIES[tidied.difficulty].failures) / TICKS_PER_ORBIT;
        if (chance <= 0) return;
        const r = nextRandom(random);
        random = r.state;
        if (r.value >= chance) return;
        damaged.push(key);
        const name = equipmentName(equipment);
        const where = `${kind === "slot" ? "in" : "on"} the ${MODULE_TYPES[module.type].name.toLowerCase()}`;
        news.push(`The ${name} ${where} has failed from wear. It's damaged, and does nothing until crew repair it.`);
        // Internal equipment that draws power can catch fire as it fails (#165); outside there's no air to burn.
        const type = EQUIPMENT_TYPES[equipment];
        if (kind !== "slot" || type.draw <= 0 || !MODULE_TYPES[module.type].pressurised || fires.some((f) => f.moduleId === module.id)) return;
        const f = nextRandom(random);
        random = f.state;
        if (f.value >= FIRE.startChance) return;
        fires.push({ moduleId: module.id, size: "small", since: tidied.tick });
        news.push(`Fire! The failing ${name} has set the ${MODULE_TYPES[module.type].name.toLowerCase()} alight. Fight it with extinguishers, or seal it off.`);
      });
    };
    each(module.slots, "slot", running.slots);
    each(module.hardpoints, "hardpoint", running.hardpoints);
  }
  return {
    ...tidied,
    wear,
    damaged,
    fires,
    campaign: {
      ...c,
      failures: { ...c.failures, random },
      news: news.length === 0 ? c.news : [...c.news, ...news.map((text) => ({ tick: tidied.tick, text, change: 0 }))].slice(-CAMPAIGN_ECONOMY.newsKept),
    },
  };
}
