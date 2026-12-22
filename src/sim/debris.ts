// Debris strikes (#158). A strike picks a side of the station by the content
// weights, relative to the Attitude, then an open module face on that side.
// Shielding there stops most; otherwise it makes a small leak, a large leak,
// or damages a piece of external equipment on that face, which then does
// nothing until a Repair spacewalk. A seeded threat budget paces them: one
// every few orbits, from chapter 3, unless held off. Strikes have a generator
// of their own, so contracts and the board don't shift them.
import { ATTITUDE, CAMPAIGN_ECONOMY, CROSSING, DEBRIS, DIFFICULTIES, EQUIPMENT_TYPES, MODULE_TYPES, ORBITS, type EquipmentType, type Side } from "./content";
import { eraDebris } from "./eras";
import { exposedModules, facesOf, facingOf, type FaceExposure, type Facing } from "./attitude";
import { fittedOn, mountKey, parseMountKey, type MountRef } from "./equipment";
import { hatchesOf, toggleHatch } from "./hatches";
import { hardpointPositionsOf } from "./geometry";
import { withLeak } from "./leaks";
import { nextRandom } from "./random";
import type { ModuleId, Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

/** A damaged mount's name: its module and index (a hardpoint unless said otherwise). */
export const damageKey = (moduleId: ModuleId, index: number, kind: MountRef["kind"] = "hardpoint"): string => mountKey(moduleId, { kind, index });

/** Whether anything fitted on this module is damaged (#229). */
export const moduleDamaged = (station: Station, moduleId: ModuleId): boolean =>
  station.damaged.length > 0 && station.damaged.some((key) => parseMountKey(key)?.moduleId === moduleId);

/** Whether the equipment on this mount (a hardpoint unless said otherwise) is damaged: it does nothing until repaired. */
export const isDamaged = (station: Station, moduleId: ModuleId, index: number, kind: MountRef["kind"] = "hardpoint"): boolean =>
  station.damaged.length > 0 && station.damaged.includes(damageKey(moduleId, index, kind));

/** The threat budget's state: its own generator, when the next strike comes, and whether strikes are held off. */
export interface DebrisState {
  random: number;
  /** The tick of the next paced strike, once scheduled. */
  nextAt?: number;
  /** Held off: no paced strikes (until the first leak is patched). */
  held?: boolean;
  /** When a chapter's first leak comes (#159), until it has. */
  firstLeakAt?: number;
  /** The chapter's first leak: letting air out, then patched. */
  firstLeak?: "leaking" | "patched";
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

/** The last strike (#272), for its flash; no rule reads it. */
export type LastStrike = Pick<Strike, "side" | "outcome" | "moduleId" | "hardpoint"> & { tick: number };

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
    station: s.campaign ? { ...s, campaign: { ...s.campaign, lastStrike: { tick: station.tick, side, outcome, ...extra } } } : s,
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
      withLeak(station, module.id, size, side),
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
function gapTicks(r: number, debris = 1): number {
  const { min, max } = DEBRIS.gapOrbits;
  return Math.round(((min + (max - min) * r) / debris) * TICKS_PER_ORBIT);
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
  let state = debris.random;
  const draw = () => {
    const r = nextRandom(state);
    state = r.state;
    return r.value;
  };
  const news = (s: Station, text: string, d: DebrisState): Station => {
    const sc = s.campaign as NonNullable<Station["campaign"]>;
    return { ...s, campaign: { ...sc, debris: { ...d, random: state }, news: [...sc.news, { tick: station.tick, text, change: 0 }].slice(-CAMPAIGN_ECONOMY.newsKept) } };
  };
  // The chapter's first leak (#159), with guided steps; paced strikes wait until it's patched.
  if (debris.firstLeakAt !== undefined && station.tick >= debris.firstLeakAt) {
    const { firstLeakAt: _due, ...rest } = debris;
    const id = firstLeakModule(station, draw);
    if (id === undefined) return news(station, "Mission control: a debris strike missed the station. Strikes will come, though: be ready.", { ...rest, firstLeak: "patched", held: false });
    return news(
      withLeak(station, id, "small"),
      "Mission control: something small hit the station, and it's losing air. A small leak, somewhere. Close hatches to find which side it's on.",
      { ...rest, firstLeak: "leaking" },
    );
  }
  if (debris.firstLeak === "leaking" && station.leaks.length === 0) {
    return news(station, "Mission control: the first leak is patched. Well done. Debris will keep coming, mostly from the front: shield what faces it.", { ...debris, firstLeak: "patched", held: false });
  }
  if (debris.held) return station;
  // Easy has no paced strikes (#244); the first leak above still teaches.
  // A debris season (#253) brings them twice as often.
  const pace = DIFFICULTIES[station.difficulty].debris * ORBITS[station.orbit].debris * eraDebris(c);
  if (pace <= 0) return station;
  if (debris.nextAt === undefined) {
    debris = { ...debris, nextAt: station.tick + gapTicks(draw(), pace) };
    return { ...station, campaign: { ...c, debris: { ...debris, random: state } } };
  }
  if (station.tick < debris.nextAt) return station;
  // No paced strikes through the crossing, from its first warning to its last pass (#160).
  const x = c.crossing;
  if (x && !x.through && station.tick >= x.at - CROSSING.warningOrbits * TICKS_PER_ORBIT && station.tick < x.at + ((CROSSING.passes - 1) * CROSSING.gapOrbits + CROSSING.passOrbits) * TICKS_PER_ORBIT) {
    const after = x.at + ((CROSSING.passes - 1) * CROSSING.gapOrbits + CROSSING.passOrbits) * TICKS_PER_ORBIT;
    return { ...station, campaign: { ...c, debris: { ...debris, nextAt: after + gapTicks(draw(), pace), random: state } } };
  }
  const { station: struck, strike } = debrisStrike(station, draw);
  const nextAt = station.tick + gapTicks(draw(), pace);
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

/**
 * Where a chapter's first leak goes (#159): a pressurised module, never the
 * hub or a visiting spacecraft, whose hatches can all be closed around it
 * (crew there have somewhere to go), picked by the seeded generator.
 */
function firstLeakModule(station: Station, draw: () => number): ModuleId | undefined {
  const candidates = exposedModules(station).filter((m) => {
    if (!MODULE_TYPES[m.type].pressurised || m.type === "docking-hub" || m.attachment) return false;
    const around = hatchesOf(station).filter(({ connection: { a, b } }) => a.moduleId === m.id || b.moduleId === m.id);
    if (around.length === 0) return false;
    let s: Station = station;
    for (const h of around) {
      const closed = toggleHatch(s, h.key, m.id);
      if (!closed.ok) return false;
      s = closed.station;
    }
    return true;
  });
  return candidates[Math.floor(draw() * candidates.length)]?.id;
}

/** Damage on mounts that no longer hold equipment is forgotten. */
export function tidyDamage(station: Station): Station {
  if (station.damaged.length === 0) return station;
  const damaged = station.damaged.filter((key) => {
    const at = parseMountKey(key);
    const module = at && station.modules.find((m) => m.id === at.moduleId);
    return module ? fittedOn(module, (at as NonNullable<typeof at>).mount) !== null : false;
  });
  return damaged.length === station.damaged.length ? station : { ...station, damaged };
}
