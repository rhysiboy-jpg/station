// The Centrifuge (#255, rule R31), Free play's: a Spin hub joined to the station, and a Centrifuge ring at its
// Spin port. The hub keeps its Spin envelope clear: the 9×3 cells around where its ring goes. Once joined, the
// ring spins up over a few orbits before its beds count; then, while the hub is online, crew sleeping in it tire
// at half the rate and fatigued crew there recover. The spin disturbs labs near the hub.
import { CENTRIFUGE, MODULE_TYPES, type ModuleTypeId } from "./content";
import { facingCell, footprintOf, portsAlign, portsOf, type GridCell, type Placement } from "./geometry";
import { rememberedByKey } from "./memo";
import type { ModuleId, PlacedModule, Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

export const SPIN_HUB: ModuleTypeId = "spin-hub";
export const RING: ModuleTypeId = "centrifuge-ring";

const key = (c: GridCell): string => `${c.x},${c.y}`;

/** The cell a Spin hub's Spin port faces: where its ring's middle goes. */
export function ringMiddle(hub: Placement): GridCell | undefined {
  const port = portsOf(hub).find((p) => p.kind === "spin");
  return port ? facingCell(port) : undefined;
}

/** A Spin hub's Spin envelope (R31), as cell keys: around where its ring goes, the hub's own cells apart. */
export function spinEnvelope(hub: Placement): Set<string> {
  const cells = new Set<string>();
  const port = portsOf(hub).find((p) => p.kind === "spin");
  if (!port) return cells;
  const middle = facingCell(port);
  const along = port.side === "north" || port.side === "south" ? { x: 0, y: 1 } : { x: 1, y: 0 };
  const across = { x: along.y, y: along.x };
  for (let a = -CENTRIFUGE.along; a <= CENTRIFUGE.along; a++) {
    for (let b = -CENTRIFUGE.across; b <= CENTRIFUGE.across; b++) {
      cells.add(key({ x: middle.x + a * along.x + b * across.x, y: middle.y + a * along.y + b * across.y }));
    }
  }
  for (const c of footprintOf(hub)) cells.delete(key(c));
  return cells;
}

const layoutKey = (modules: PlacedModule[]) => modules.map((m) => `${m.id}:${m.type}:${m.position.x},${m.position.y}:${m.rotation}`).join("|");

/** Every cell inside some Spin hub's envelope, with the hub whose it is. Worked out once per layout. */
export const envelopeCells = rememberedByKey(layoutKey, (modules: PlacedModule[]): Map<string, ModuleId> => {
  const cells = new Map<string, ModuleId>();
  for (const m of modules) {
    if (m.type !== SPIN_HUB) continue;
    for (const c of spinEnvelope(m)) cells.set(c, m.id);
  }
  return cells;
});

/** Whether a cell is in a Spin hub's envelope: nothing but its ring may be built there. */
export const inSpinEnvelope = (station: Station, cell: GridCell): boolean => envelopeCells(station.modules).has(key(cell));

/** The Spin hub a ring is joined to, if any: the one whose Spin port lines up with the ring's. */
export function hubOf(station: Station, ring: PlacedModule): PlacedModule | undefined {
  if (ring.type !== RING) return undefined;
  const [port] = portsOf(ring);
  if (!port) return undefined;
  return station.modules.find((m) => m.type === SPIN_HUB && portsOf(m).some((p) => p.kind === "spin" && portsAlign(p, port)));
}

/** Whether a ring is still spinning up: its beds don't count and no crew move in. */
export const spinningUp = (station: Station, m: PlacedModule): boolean => m.spinUntil !== undefined && m.spinUntil > station.tick;

/** How far a ring has spun up, 0 to 1; 1 once it's done (or it was never spinning up). */
export function spinUpProgress(station: Station, m: PlacedModule): number {
  if (m.spinUntil === undefined) return 1;
  const total = CENTRIFUGE.spinUpOrbits * TICKS_PER_ORBIT;
  return Math.min(1, Math.max(0, 1 - (m.spinUntil - station.tick) / total));
}

const hubOnline = (station: Station, hub: PlacedModule | undefined): hub is PlacedModule => hub !== undefined && !hub.attachment && !station.offline.includes(hub.id);

/** Whether a ring is spinning: joined to an online hub. While spinning up, too: it disturbs labs either way. */
export const ringSpinning = (station: Station, ring: PlacedModule): boolean => ring.type === RING && !ring.attachment && hubOnline(station, hubOf(station, ring));

/** Whether a ring gives partial gravity now (R31): spinning, and spun up. */
export const ringWorking = (station: Station, ring: PlacedModule): boolean => ringSpinning(station, ring) && !spinningUp(station, ring);

/** The rings giving partial gravity now. */
export const workingRings = (station: Station): Set<ModuleId> => new Set(station.modules.filter((m) => ringWorking(station, m)).map((m) => m.id));

/** The ticks of the ring's spin-up, from when it joins. */
export const spinUpTicks = (): number => CENTRIFUGE.spinUpOrbits * TICKS_PER_ORBIT;

/**
 * One tick: rings that have finished spinning up are ready, with news. A ring joins spinning up (in docking);
 * this clears it once done.
 */
export function stepSpinUp(station: Station): Station {
  const done = station.modules.filter((m) => m.spinUntil !== undefined && m.spinUntil <= station.tick);
  if (done.length === 0) return station;
  const ids = new Set(done.map((m) => m.id));
  const modules = station.modules.map((m) => {
    if (!ids.has(m.id)) return m;
    const { spinUntil: _done, ...ready } = m;
    return ready;
  });
  const c = station.campaign;
  const text = `The Centrifuge ring has spun up: its ${MODULE_TYPES[RING].beds} beds are ready, in partial gravity. Crew sleeping there tire at half the rate.`;
  return { ...station, modules, ...(c ? { campaign: { ...c, news: [...c.news, { tick: station.tick, text, change: 0 }] } } : {}) };
}

/** The cells a placement preview marks as spin envelope (R31): every hub's on the station, and the previewed hub's. */
export function envelopePreview(station: Station, placement: Placement | undefined): GridCell[] {
  const keys = new Set(envelopeCells(station.modules).keys());
  if (placement?.type === SPIN_HUB) for (const c of spinEnvelope(placement)) keys.add(c);
  return [...keys].map((k) => {
    const [x, y] = k.split(",").map(Number);
    return { x: x as number, y: y as number };
  });
}
