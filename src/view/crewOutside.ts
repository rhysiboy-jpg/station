// The ways a spacewalk takes over the outside of the station (#387): along the
// outlines of its hulls, close enough to hold on, and over its trusses; past
// whatever equipment is in the way. Over a room or a spacecraft only when
// there's no other way. Pure geometry: no Pixi.
import { footprintOf, isSpacecraft, MODULE_TYPES, type ModuleId, type PlacedModule } from "../sim";
import { openWay, type Way } from "./crewWays";
import { CELL, hullBounds, type Point } from "./geometry";

/** How far apart the points of the outside are: four to a cell, the outer ones an arm's length off the hull beside it. */
const STEP = 12;
const PER_CELL = CELL / STEP;
/** What a step costs along a hull or a truss, further off, out of reach of anything, and over a room. */
const HELD = 1;
const STRETCHED = 2;
const ADRIFT = 8;
const OVER = 40;

/** The outside of a station as it's laid out: what each point costs to cross, with room to go round it all. */
export interface Outside {
  left: number;
  top: number;
  across: number;
  down: number;
  cost: Float32Array;
  /** The module at each cell of it, by the cell's own numbers. */
  at: Map<string, PlacedModule>;
  modules: ReadonlyMap<ModuleId, PlacedModule>;
}

/** Whether crew go round a module and not over it: a room, or a spacecraft. */
const solid = (m: PlacedModule | undefined): boolean => m !== undefined && (MODULE_TYPES[m.type].pressurised || isSpacecraft(m.type));

export function outsideOf(modules: ReadonlyMap<ModuleId, PlacedModule>): Outside {
  const at = new Map<string, PlacedModule>();
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const m of modules.values()) {
    // Still on its way in: there's nothing there yet to hold.
    if (m.attachment?.stage === "docking") continue;
    for (const c of footprintOf(m)) {
      at.set(`${c.x},${c.y}`, m);
      [x0, y0, x1, y1] = [Math.min(x0, c.x), Math.min(y0, c.y), Math.max(x1, c.x), Math.max(y1, c.y)];
    }
  }
  if (at.size === 0) [x0, y0, x1, y1] = [0, 0, 0, 0];
  const [cx, cy] = [x0 - 1, y0 - 1];
  const [across, down] = [(x1 - x0 + 3) * PER_CELL, (y1 - y0 + 3) * PER_CELL];
  const cost = new Float32Array(across * down);
  for (let j = 0; j < down; j++)
    for (let i = 0; i < across; i++) {
      const [x, y] = [cx + Math.floor(i / PER_CELL), cy + Math.floor(j / PER_CELL)];
      const here = at.get(`${x},${y}`);
      if (here) cost[j * across + i] = solid(here) ? OVER : HELD;
      else {
        // How many points off the nearest thing there is to hold, in the cells round this one.
        const [u, v] = [i % PER_CELL, j % PER_CELL];
        let least = Infinity;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++)
            if (at.has(`${x + dx},${y + dy}`)) least = Math.min(least, Math.max(dx < 0 ? u : dx > 0 ? PER_CELL - 1 - u : 0, dy < 0 ? v : dy > 0 ? PER_CELL - 1 - v : 0));
        cost[j * across + i] = least === 0 ? HELD : least === 1 ? STRETCHED : ADRIFT;
      }
    }
  return { left: cx * CELL + STEP / 2, top: cy * CELL + STEP / 2, across, down, cost, at, modules };
}

const pointAt = (o: Outside, n: number): Point => ({ x: o.left + (n % o.across) * STEP, y: o.top + Math.floor(n / o.across) * STEP });
const nearest = (o: Outside, p: Point): number => {
  const clamp = (n: number, most: number) => Math.max(0, Math.min(most - 1, Math.round(n)));
  return clamp((p.y - o.top) / STEP, o.down) * o.across + clamp((p.x - o.left) / STEP, o.across);
};
const cellAt = (o: Outside, n: number): PlacedModule | undefined => {
  const p = pointAt(o, n);
  return o.at.get(`${Math.floor(p.x / CELL)},${Math.floor(p.y / CELL)}`);
};

/** The points crew come out at from an airlock: beside its hull, or on its own roof if it's built in on every side. */
function hatchesOf(o: Outside, airlock: PlacedModule): Set<number> {
  const [beside, roof] = [new Set<number>(), new Set<number>()];
  // Only the points on it and one off it.
  const cells = footprintOf(airlock);
  const span = (at: (c: { x: number; y: number }) => number, from: number): [number, number] => [Math.min(...cells.map(at)) * PER_CELL - from - 1, (Math.max(...cells.map(at)) + 1) * PER_CELL - from];
  const [i0, i1] = span((c) => c.x, Math.floor(o.left / CELL) * PER_CELL);
  const [j0, j1] = span((c) => c.y, Math.floor(o.top / CELL) * PER_CELL);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const n = j * o.across + i;
    const here = cellAt(o, n);
    if (here === airlock) roof.add(n);
    else if (!solid(here)) for (const next of [n - 1, n + 1, n - o.across, n + o.across]) if (next >= 0 && next < o.cost.length && cellAt(o, next) === airlock) beside.add(n);
  }
  return beside.size > 0 ? beside : roof;
}

/** The cheapest way from a point to the first of these. */
function reach(o: Outside, from: number, to: ReadonlySet<number>): number[] | undefined {
  const best = new Float32Array(o.cost.length).fill(Infinity);
  const via = new Int32Array(o.cost.length).fill(-1);
  const done = new Uint8Array(o.cost.length);
  // Costs are small and whole but for the diagonals, so points wait in a list for each.
  const waiting: number[][] = [[from]];
  best[from] = 0;
  for (let c = 0; c < waiting.length; c++) {
    const list = waiting[c];
    if (!list) continue;
    for (let k = 0; k < list.length; k++) {
      const at = list[k]!;
      if (done[at]) continue;
      done[at] = 1;
      if (to.has(at)) {
        const way = [at];
        for (let p = via[at]!; p >= 0; p = via[p]!) way.unshift(p);
        return way;
      }
      const [x, y] = [at % o.across, Math.floor(at / o.across)];
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const [nx, ny] = [x + dx, y + dy];
          if ((dx === 0 && dy === 0) || nx < 0 || ny < 0 || nx >= o.across || ny >= o.down) continue;
          const next = ny * o.across + nx;
          // Round a corner, not through it.
          if (dx !== 0 && dy !== 0 && (o.cost[y * o.across + nx]! >= OVER || o.cost[ny * o.across + x]! >= OVER)) continue;
          const cost = best[at]! + Math.hypot(dx, dy) * o.cost[next]!;
          if (cost >= best[next]! - 1e-4) continue;
          best[next] = cost;
          via[next] = at;
          (waiting[Math.floor(cost)] ??= []).push(next);
        }
    }
  }
  return undefined;
}

/** Only the points a way turns at. */
const turns = (o: Outside, way: number[]): Point[] =>
  way.filter((n, i) => i === 0 || i === way.length - 1 || n - way[i - 1]! !== way[i + 1]! - n).map((n) => pointAt(o, n));

/** The place on the nearest hull or truss to a point: where a tether is clipped. */
export function holdNear(o: Outside, p: Point): Point {
  let best = p;
  let least = Infinity;
  const [cx, cy] = [Math.floor(p.x / CELL), Math.floor(p.y / CELL)];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const m = o.at.get(`${cx + dx},${cy + dy}`);
      if (!m) continue;
      const { left, top, width, height } = hullBounds(m);
      const at = { x: Math.max(left + 2, Math.min(left + width - 2, p.x)), y: Math.max(top + 2, Math.min(top + height - 2, p.y)) };
      const far = Math.hypot(at.x - p.x, at.y - p.y);
      if (far < least) [best, least] = [at, far];
    }
  return best;
}

/** From a place outside to where crew go in at this airlock, just inside its hull. The other way round, it's the way out. */
export function wayToAirlock(o: Outside, from: Point, airlock: ModuleId, out: boolean): Way | undefined {
  const module = o.modules.get(airlock);
  if (!module) return undefined;
  const way = reach(o, nearest(o, from), hatchesOf(o, module));
  if (!way) return undefined;
  const points = turns(o, way);
  const last = points[points.length - 1]!;
  const { left, top, width, height } = hullBounds(module);
  const hatch = { x: Math.max(left, Math.min(left + width, last.x)), y: Math.max(top, Math.min(top + height, last.y)) };
  const line = joined([{ x: from.x, y: from.y }, ...points, hatch]);
  return openWay(airlock, out ? line.reverse() : line);
}

/** From one place outside to another. */
export function wayOutside(o: Outside, from: Point, to: Point, id: ModuleId): Way | undefined {
  const way = reach(o, nearest(o, from), new Set([nearest(o, to)]));
  return way && openWay(id, joined([{ x: from.x, y: from.y }, ...turns(o, way), { x: to.x, y: to.y }]));
}

/** Without points that are all but the same, nor doubling back to reach the first or from the last. */
function joined(line: Point[]): Point[] {
  const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
  const out = line.filter((p, i) => i === 0 || i === line.length - 1 || far(p, line[i - 1]!) > 0.5);
  if (out.length > 3 && far(out[0]!, out[2]!) < far(out[1]!, out[2]!)) out.splice(1, 1);
  if (out.length > 3 && far(out[out.length - 1]!, out[out.length - 3]!) < far(out[out.length - 2]!, out[out.length - 3]!)) out.splice(out.length - 2, 1);
  return out;
}

/** Two places to hold on beside each other near a point, clear of rooms: where a module is being joined on. None if it's built in all round. */
export function holdsBeside(o: Outside, p: Point): [Point, Point] | undefined {
  const near = [...o.cost.keys()].filter((n) => o.cost[n]! <= STRETCHED).map((n) => pointAt(o, n)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
  const [first] = near;
  const second = first && near.find((q) => Math.hypot(q.x - first.x, q.y - first.y) > 26);
  return second && [first, second];
}
