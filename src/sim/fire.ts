// Fire (#165, rule R10): a fire belongs to its module. It starts small and
// grows large; by size it burns oxygen, makes heat and makes Smoke (the air
// model and the heat model read those from here); a large fire spreads to its
// neighbours through open hatches. Crew put it out with extinguishers.
import { CAMPAIGN_ECONOMY, EQUIPMENT_TYPES, FIRE, MODULE_TYPES } from "./content";
import { mountKey } from "./equipment";
import { connectionsFor } from "./placement";
import type { Fire, ModuleId, Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

export const fireIn = (station: Station, moduleId: ModuleId): Fire | undefined =>
  station.fires.length === 0 ? undefined : station.fires.find((f) => f.moduleId === moduleId);

/** kW of heat a module's fire makes. */
export const fireHeatKw = (station: Station, moduleId: ModuleId): number => {
  const fire = fireIn(station, moduleId);
  return fire ? FIRE[fire.size].heatKw : 0;
};

/** A new small fire in a module, if it's pressurised and not already burning. */
export function withFire(station: Station, moduleId: ModuleId): Station {
  const module = station.modules.find((m) => m.id === moduleId);
  if (!module || !MODULE_TYPES[module.type].pressurised || fireIn(station, moduleId)) return station;
  return { ...station, fires: [...station.fires, { moduleId, size: "small", since: station.tick }] };
}

const nameOf = (station: Station, id: ModuleId) => MODULE_TYPES[station.modules.find((m) => m.id === id)?.type ?? "core-node"].name.toLowerCase();

/**
 * One tick of fire: small fires grow large; large ones spread through open
 * hatches; a fire sealed off behind its hatches starves, leaving its module
 * Burnt out (#166): offline, its internal equipment damaged. All news.
 */
export function stepFires(station: Station): Station {
  if (station.fires.length === 0) return station;
  const grow = FIRE.growOrbits * TICKS_PER_ORBIT;
  const spread = FIRE.spreadOrbits * TICKS_PER_ORBIT;
  // Fires whose module is gone go out with it.
  let fires = station.fires.filter((f) => station.modules.some((m) => m.id === f.moduleId));
  const news: string[] = [];
  fires = fires.map((f) => {
    if (f.size === "small" && station.tick - f.since >= grow) {
      news.push(`The fire in the ${nameOf(station, f.moduleId)} has grown large. Put it out, or seal it off.`);
      return { ...f, size: "large", since: station.tick };
    }
    return f;
  });
  // Sealed off: no open way for air in or out. Starved, it leaves the module burnt out.
  const open = connectionsFor(station, "air");
  const sealed = (id: ModuleId) => !open.some(({ a, b }) => a.moduleId === id || b.moduleId === id);
  const starve = FIRE.starveOrbits * TICKS_PER_ORBIT;
  let { burntOut, offline, damaged } = station;
  fires = fires.flatMap((f) => {
    if (!sealed(f.moduleId)) {
      const { sealedSince: _open, ...rest } = f;
      return [rest];
    }
    const since = f.sealedSince ?? station.tick;
    if (station.tick - since < starve) return [{ ...f, sealedSince: since }];
    const module = station.modules.find((m) => m.id === f.moduleId);
    burntOut = [...burntOut, f.moduleId];
    if (!offline.includes(f.moduleId)) offline = [...offline, f.moduleId].sort((x, y) => x - y);
    const inside = (module?.slots ?? []).flatMap((e, index) => (e && (EQUIPMENT_TYPES[e] as { shields?: number }).shields === undefined ? [mountKey(f.moduleId, { kind: "slot", index })] : []));
    damaged = [...damaged, ...inside.filter((k) => !damaged.includes(k))];
    news.push(`The fire in the ${nameOf(station, f.moduleId)} has burnt itself out behind its hatches. The module is burnt out: offline, everything inside damaged, until crew refit it.`);
    return [];
  });
  const burning = new Set(fires.map((f) => f.moduleId));
  for (const f of [...fires]) {
    if (f.size !== "large" || station.tick - f.since < spread) continue;
    for (const { a, b } of connectionsFor(station, "air")) {
      const other = a.moduleId === f.moduleId ? b.moduleId : b.moduleId === f.moduleId ? a.moduleId : undefined;
      if (other === undefined || burning.has(other)) continue;
      const module = station.modules.find((m) => m.id === other);
      if (!module || !MODULE_TYPES[module.type].pressurised) continue;
      burning.add(other);
      fires.push({ moduleId: other, size: "small", since: station.tick });
      news.push(`The fire has spread from the ${nameOf(station, f.moduleId)} to the ${nameOf(station, other)}, through an open hatch.`);
    }
  }
  const c = station.campaign;
  return {
    ...station,
    fires,
    burntOut,
    offline,
    damaged,
    ...(c && news.length > 0 ? { campaign: { ...c, news: [...c.news, ...news.map((text) => ({ tick: station.tick, text, change: 0 }))].slice(-CAMPAIGN_ECONOMY.newsKept) } } : {}),
  };
}
