// Debris strikes (#158). A strike picks a side of the station by the content
// weights, relative to the Attitude, then an open module face on that side.
// Shielding there stops most; otherwise it makes a small leak, a large leak,
// or damages a piece of external equipment on that face, which then does
// nothing until a Repair spacewalk. A seeded threat budget paces them: one
// every few orbits, from chapter 3, unless held off. Strikes have a generator
// of their own, so contracts and the board don't shift them.
import { ATTITUDE, CAMPAIGN_ECONOMY, DEBRIS, EQUIPMENT_TYPES, MODULE_TYPES, type EquipmentType, type Side } from "./content";
import { facesOf, facingOf, type FaceExposure, type Facing } from "./attitude";
import { hardpointPositionsOf } from "./geometry";
import { withLeak } from "./leaks";
import { nextRandom } from "./random";
import type { ModuleId, Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

/** A damaged hardpoint's name: its module and index. */
export const damageKey = (moduleId: ModuleId, index: number): string => `${moduleId}:${index}`;

/** Whether the equipment on this hardpoint is damaged: it does nothing until repaired. */
export const isDamaged = (station: Station, moduleId: ModuleId, index: number): boolean =>
  station.damaged.length > 0 && station.damaged.includes(damageKey(moduleId, index));

/** The threat budget's state: its own generator, when the next strike comes, and whether strikes are held off. */
export interface DebrisState {
  random: number;
  /** The tick of the next paced strike, once scheduled. */
  nextAt?: number;
  /** Held off: no paced strikes (until the first leak is patched). */
  held?: boolean;
}

/** What a strike did, for its news and for tests. */
export type StrikeOutcome = "missed" | "stopped" | "small" | "large" | "equipment" | "glanced";

export interface Strike {
  side: Side;
  facing: Facing;
  outcome: StrikeOutcome;
  moduleId?: ModuleId;
  /** The hardpoint damaged, for an equipment outcome. */
  hardpoint?: number;
  text: string;
}

const SIDES: Side[] = ["north", "east", "south", "west"];

/** Picks from weights summing to 1. */
function pick<T extends string>(weights: [T, number][], r: number): T {
  let sum = 0;
  for (const [key, w] of weights) {
    sum += w;
    if (r < sum) return key;
  }
  return (weights.at(-1) as [T, number])[0];
}

const where: Record<Facing, string> = { front: "front", flank: "flank", rear: "rear" };

/** One strike on the station, drawing what it needs from `draw`. Pure: the station after, and what happened. */
export function debrisStrike(station: Station, draw: () => number): { station: Station; strike: Strike } {
  const attitude = station.campaign?.attitude ?? "east";
  // The side, by weight: front, each flank, rear.
  const side = pick(
    SIDES.map((s): [Side, number] => [s, DEBRIS.sides[facingOf(s, attitude)]]),
    draw(),
  );
  const facing = facingOf(side, attitude);
  const faces = facesOf(station, attitude).filter((f) => f.side === side && f.open);
  const face: FaceExposure | undefined = faces[Math.floor(draw() * faces.length)];
  const done = (s: Station, outcome: StrikeOutcome, text: string, extra: Partial<Strike> = {}) => ({
    station: s,
    strike: { side, facing, outcome, text, ...extra },
  });
  if (!face) return done(station, "missed", `Debris flew past the station's ${where[facing]} without hitting anything.`);
  const module = station.modules.find((m) => m.id === face.moduleId);
  if (!module) return done(station, "missed", "Debris flew past the station.");
  const name = MODULE_TYPES[module.type].name.toLowerCase();
  const at = { moduleId: module.id };
  // Shielding on the face takes the hit, at its chance.
  const shield = face.shielded ? Math.max(...hardpointPositionsOf(module).flatMap((h, i) => {
    const id = module.hardpoints[i];
    return h.side === side && id ? [(EQUIPMENT_TYPES[id] as EquipmentType).shields ?? 0] : [];
  })) : 0;
  const shieldRoll = draw();
  if (shield > 0 && shieldRoll < shield) return done(station, "stopped", `Debris hit the shielding on the ${name}'s ${where[facing]}. No damage.`, at);
  const outcome = pick(Object.entries(DEBRIS.outcomes) as ["small" | "large" | "equipment", number][], draw());
  const pressurised = MODULE_TYPES[module.type].pressurised;
  // External equipment on the face that can be damaged: not shielding, not already damaged.
  const targets = hardpointPositionsOf(module).flatMap((h, i) => {
    const id = module.hardpoints[i];
    return h.side === side && id && (EQUIPMENT_TYPES[id] as EquipmentType).shields === undefined && !isDamaged(station, module.id, i) ? [i] : [];
  });
  const damage = (): { station: Station; strike: Strike } => {
    const index = targets[Math.floor(draw() * targets.length)] as number;
    const equipment = EQUIPMENT_TYPES[module.hardpoints[index] as keyof typeof EQUIPMENT_TYPES].name.toLowerCase();
    return done(
      { ...station, damaged: [...station.damaged, damageKey(module.id, index)] },
      "equipment",
      `Debris struck the ${equipment} on the ${name}: it's damaged, and does nothing until crew repair it on a spacewalk.`,
      { ...at, hardpoint: index },
    );
  };
  const leak = (size: "small" | "large") =>
    done(
      withLeak(station, module.id, size),
      size,
      size === "large"
        ? `Debris holed the ${name}: a large leak! Seal it off behind its hatches, or patch it now.`
        : `Debris struck the station's ${where[facing]}: a small leak. Air is being lost somewhere there; close hatches to find which side.`,
      at,
    );
  if (outcome === "equipment") {
    if (targets.length > 0) return damage();
    if (pressurised) return leak("small");
  } else {
    if (pressurised) return leak(outcome);
    if (targets.length > 0) return damage();
  }
  return done(station, "glanced", `Debris glanced off the ${name}. No damage.`, at);
}

/** A fresh threat budget for a campaign: its generator seeded from the campaign's seed. */
export const newDebris = (seed: number): DebrisState => ({ random: (seed ^ 0x5bd1e995) >>> 0 });

/** Ticks until the next paced strike: a seeded pick between the gap's two ends. */
function gapTicks(r: number): number {
  const { min, max } = DEBRIS.gapOrbits;
  return Math.round((min + (max - min) * r) * TICKS_PER_ORBIT);
}

/**
 * The threat budget's tick: from chapter 3, once an attitude is chosen and
 * unless held off, schedule the next strike and strike when it's due. Strikes
 * are news.
 */
export function stepDebris(station: Station): Station {
  const c = station.campaign;
  if (!c || c.chapter < ATTITUDE.fromChapter || !c.attitude) return station;
  let debris = c.debris ?? newDebris(c.seed);
  if (debris.held) return station;
  let state = debris.random;
  const draw = () => {
    const r = nextRandom(state);
    state = r.state;
    return r.value;
  };
  if (debris.nextAt === undefined) {
    debris = { ...debris, nextAt: station.tick + gapTicks(draw()) };
    return { ...station, campaign: { ...c, debris: { ...debris, random: state } } };
  }
  if (station.tick < debris.nextAt) return station;
  const { station: struck, strike } = debrisStrike(station, draw);
  const nextAt = station.tick + gapTicks(draw());
  const sc = struck.campaign as NonNullable<Station["campaign"]>;
  return {
    ...struck,
    campaign: {
      ...sc,
      debris: { ...debris, nextAt, random: state },
      news: [...sc.news, { tick: station.tick, text: strike.text, change: 0 }].slice(-CAMPAIGN_ECONOMY.newsKept),
    },
  };
}

/** Damage on hardpoints that no longer hold equipment is forgotten. */
export function tidyDamage(station: Station): Station {
  if (station.damaged.length === 0) return station;
  const damaged = station.damaged.filter((key) => {
    const [id, index] = key.split(":").map(Number);
    return station.modules.find((m) => m.id === id)?.hardpoints[index as number] != null;
  });
  return damaged.length === station.damaged.length ? station : { ...station, damaged };
}
