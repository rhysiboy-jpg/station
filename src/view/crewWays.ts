// The ways crew take through the station (#385, #386): over the floor of the
// room they're in, round what's fixed to its walls, and from module to module
// by the doorways they share. Pure geometry: no Pixi.
import { connectionsOf, hatchKey, isSpacecraft, MODULE_TYPES, type ModuleId, type PlacedModule, type Station } from "../sim";
import { bodyWide, keptClear } from "./crewLook";
import { CELL, edgeFrame, hullBounds, MODULE_INSET, WALL, type Point, type Rect } from "./geometry";

/** How far apart the points of a floor are. */
const STEP = 2;
/** What a step costs beside a fitting or over one, against one in the clear: gone past if there's another way, brushed past if not. */
const BRUSHING = 4;
const OVER = 14;

/** A room's floor, for a module at cell (0, 0): what each point costs to cross. */
interface Floor {
  left: number;
  top: number;
  across: number;
  down: number;
  cost: Float32Array;
}

const floors = new Map<string, Floor>();
const kindOf = ({ type, rotation, formerPorts }: PlacedModule): string => `${type}:${rotation}${formerPorts ? ":former" : ""}`;

function floorOf(module: PlacedModule): Floor {
  const key = kindOf(module);
  let floor = floors.get(key);
  if (floor) return floor;
  const at = { ...module, position: { x: 0, y: 0 } };
  // How far a body in motion keeps from a wall, to its middle.
  const WIDE = bodyWide(26);
  const hull = hullBounds(at);
  const [left, top] = [hull.left + WALL + WIDE, hull.top + WALL + WIDE];
  const across = Math.floor((hull.width - (WALL + WIDE) * 2) / STEP) + 1;
  const down = Math.floor((hull.height - (WALL + WIDE) * 2) / STEP) + 1;
  const clear = keptClear(at);
  const cost = new Float32Array(across * down);
  const gap = (x: number, y: number, r: Rect) => Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h));
  for (let j = 0; j < down; j++)
    for (let i = 0; i < across; i++) {
      const least = clear.reduce((n, r) => Math.min(n, gap(left + i * STEP, top + j * STEP, r)), Infinity);
      cost[j * across + i] = least >= WIDE ? 1 : least > 0 ? BRUSHING : OVER;
    }
  floors.set(key, (floor = { left, top, across, down, cost }));
  return floor;
}

/** The point of a floor nearest to a place, which may be off it. */
const nearest = (f: Floor, p: Point): number => {
  const clamp = (n: number, most: number) => Math.max(0, Math.min(most - 1, Math.round(n)));
  return clamp((p.y - f.top) / STEP, f.down) * f.across + clamp((p.x - f.left) / STEP, f.across);
};

/** The cheapest way over a floor from one point to another. */
function cross(f: Floor, from: number, to: number): number[] {
  const best = new Float32Array(f.cost.length).fill(Infinity);
  const via = new Int32Array(f.cost.length).fill(-1);
  const done = new Uint8Array(f.cost.length);
  const [tx, ty] = [to % f.across, Math.floor(to / f.across)];
  // A heap of [how promising, where], the most promising first.
  const heap: [number, number][] = [[0, from]];
  const push = (e: [number, number]): void => {
    let i = heap.push(e) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up]![0] <= heap[i]![0]) break;
      [heap[up], heap[i]] = [heap[i]!, heap[up]!];
      i = up;
    }
  };
  const pop = (): number => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      for (let i = 0; ; ) {
        let least = i;
        for (const c of [i * 2 + 1, i * 2 + 2]) if (c < heap.length && heap[c]![0] < heap[least]![0]) least = c;
        if (least === i) break;
        [heap[least], heap[i]] = [heap[i]!, heap[least]!];
        i = least;
      }
    }
    return top[1];
  };
  best[from] = 0;
  while (heap.length > 0) {
    const at = pop();
    if (at === to) break;
    if (done[at]) continue;
    done[at] = 1;
    const [x, y] = [at % f.across, Math.floor(at / f.across)];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const [nx, ny] = [x + dx, y + dy];
        if ((dx === 0 && dy === 0) || nx < 0 || ny < 0 || nx >= f.across || ny >= f.down) continue;
        const next = ny * f.across + nx;
        const cost = best[at]! + Math.hypot(dx, dy) * f.cost[next]!;
        if (cost >= best[next]!) continue;
        best[next] = cost;
        via[next] = at;
        push([cost + Math.hypot(tx - nx, ty - ny), next]);
      }
  }
  const way = [to];
  for (let at = via[to]!; at >= 0; at = via[at]!) way.unshift(at);
  return way;
}

/** The turns of a way: straight wherever that costs no more than the way does. */
function straightened(f: Floor, way: number[]): number[] {
  const at = (n: number): Point => ({ x: n % f.across, y: Math.floor(n / f.across) });
  const spent = [0];
  for (let i = 1; i < way.length; i++) {
    const [a, b] = [at(way[i - 1]!), at(way[i]!)];
    spent.push(spent[i - 1]! + Math.hypot(a.x - b.x, a.y - b.y) * f.cost[way[i]!]!);
  }
  const straight = (i: number, j: number): boolean => {
    const [a, b] = [at(way[i]!), at(way[j]!)];
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.ceil(long);
    let cost = 0;
    for (let k = 1; k <= steps; k++) cost += f.cost[Math.round(a.y + ((b.y - a.y) * k) / steps) * f.across + Math.round(a.x + ((b.x - a.x) * k) / steps)]! * (long / steps);
    return cost <= spent[j]! - spent[i]! + 0.5;
  };
  const turns = [way[0]!];
  for (let i = 0; i < way.length - 1; ) {
    let j = way.length - 1;
    while (j > i + 1 && !straight(i, j)) j--;
    turns.push(way[j]!);
    i = j;
  }
  return turns;
}

/** From one place in a room to another, as the points it turns at. */
function overFloor(module: PlacedModule, from: Point, to: Point): Point[] {
  const f = floorOf(module);
  const [ox, oy] = [module.position.x * CELL, module.position.y * CELL];
  const local = (p: Point): Point => ({ x: p.x - ox, y: p.y - oy });
  const way = straightened(f, cross(f, nearest(f, local(from)), nearest(f, local(to))));
  return way.map((n) => ({ x: ox + f.left + (n % f.across) * STEP, y: oy + f.top + Math.floor(n / f.across) * STEP }));
}

/** The doorways crew can go through now: between pressurised modules, their hatch open, and nothing still on its way in. */
interface Doorway {
  to: ModuleId;
  at: Point;
}

/** What `doorwaysOf` depends on. */
export const waysKey = (station: Station): string =>
  JSON.stringify([station.modules.map((m) => [m.id, m.type, m.position.x, m.position.y, m.rotation, m.formerPorts ?? null, m.attachment?.stage === "docking"]), station.closedHatches]);

export function doorwaysOf(station: Station): Map<ModuleId, Doorway[]> {
  const modules = new Map(station.modules.map((m) => [m.id, m]));
  const closed = new Set(station.closedHatches);
  const ways = new Map<ModuleId, Doorway[]>();
  for (const c of connectionsOf(station)) {
    const [a, b] = [modules.get(c.a.moduleId), modules.get(c.b.moduleId)];
    if (!a || !b || closed.has(hatchKey(c)) || [a, b].some((m) => !MODULE_TYPES[m.type].pressurised || m.attachment?.stage === "docking")) continue;
    const f = edgeFrame(c.a.port);
    // Halfway between the two hulls.
    const at = { x: f.x + f.out[0] * MODULE_INSET, y: f.y + f.out[1] * MODULE_INSET };
    for (const [from, to] of [[a, b], [b, a]] as const) ways.set(from.id, [...(ways.get(from.id) ?? []), { to: to.id, at }]);
  }
  return ways;
}

/** Someone's way: the line they take, and which module each stretch of it is in. */
export interface Way {
  line: Point[];
  /** How far along the line each point is. */
  far: number[];
  /** The modules it goes through, in order, and how far along it comes into each. */
  through: { id: ModuleId; from: number }[];
}

/** A way that's all in the open, beside one module: these points with their corners rounded. */
export function openWay(id: ModuleId, points: Point[]): Way {
  const line = points.length > 2 ? rounded(points) : points;
  const far = [0];
  for (let i = 1; i < line.length; i++) far.push(far[i - 1]! + long(line[i - 1]!, line[i]!));
  return { line, far, through: [{ id, from: 0 }] };
}

/** The place on a room's floor nearest to a point, which may be outside it. */
export function floorNear(module: PlacedModule, p: Point): Point {
  const f = floorOf(module);
  const [ox, oy] = [module.position.x * CELL + f.left, module.position.y * CELL + f.top];
  return { x: ox + Math.max(0, Math.min(f.across - 1, Math.round((p.x - ox) / STEP))) * STEP, y: oy + Math.max(0, Math.min(f.down - 1, Math.round((p.y - oy) / STEP))) * STEP };
}

const long = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** The modules between two, by the shortest way, and the doorways between them. None if there's no way. */
function doorwaysBetween(ways: ReadonlyMap<ModuleId, Doorway[]>, from: { id: ModuleId } & Point, to: { id: ModuleId } & Point): Doorway[] | undefined {
  const seen = new Map<ModuleId, { far: number; at: Point; way: Doorway[] }>([[from.id, { far: 0, at: from, way: [] }]]);
  const done = new Set<ModuleId>();
  for (;;) {
    let next: [ModuleId, { far: number; at: Point; way: Doorway[] }] | undefined;
    for (const e of seen) if (!done.has(e[0]) && (!next || e[1].far < next[1].far)) next = e;
    if (!next) return undefined;
    const [id, here] = next;
    if (id === to.id) return here.way;
    done.add(id);
    for (const d of ways.get(id) ?? []) {
      const far = here.far + long(here.at, d.at);
      if (!done.has(d.to) && far < (seen.get(d.to)?.far ?? Infinity)) seen.set(d.to, { far, at: d.at, way: [...here.way, d] });
    }
  }
}

/** How much of a corner is rounded off, at most: less than would touch a doorway's side. */
const ROUND = 4;
function rounded(line: Point[]): Point[] {
  const out: Point[] = [line[0]!];
  for (let i = 1; i < line.length - 1; i++) {
    const [a, b, c] = [line[i - 1]!, line[i]!, line[i + 1]!];
    const towards = (p: Point): Point => {
      const d = long(b, p) || 1;
      const by = Math.min(ROUND, d / 2) / d;
      return { x: b.x + (p.x - b.x) * by, y: b.y + (p.y - b.y) * by };
    };
    const [p, q] = [towards(a), towards(c)];
    out.push(p, { x: (p.x + q.x + b.x * 2) / 4, y: (p.y + q.y + b.y * 2) / 4 }, q);
  }
  out.push(line[line.length - 1]!);
  return out;
}

/**
 * The way from a place in one module to a place in another, or in the same one.
 * None when closed hatches or a truss are all there is between them.
 */
export function wayBetween(
  modules: ReadonlyMap<ModuleId, PlacedModule>,
  ways: ReadonlyMap<ModuleId, Doorway[]>,
  from: { id: ModuleId } & Point,
  to: { id: ModuleId } & Point,
): Way | undefined {
  const doors = doorwaysBetween(ways, from, to);
  if (!doors) return undefined;
  const line: Point[] = [{ x: from.x, y: from.y }];
  const enters: { id: ModuleId; at: Point }[] = [];
  let here: ModuleId = from.id;
  const add = (p: Point): void => void (long(line[line.length - 1]!, p) > 0.01 && line.push(p));
  for (const d of [...doors, { to: undefined, at: to }]) {
    const module = modules.get(here);
    if (!module) return undefined;
    // Nobody is seen inside a spacecraft: they come and go at its hatch.
    if (!isSpacecraft(module.type)) overFloor(module, line[line.length - 1]!, d.at).forEach(add);
    add({ x: d.at.x, y: d.at.y });
    if (d.to !== undefined) enters.push({ id: (here = d.to), at: d.at });
  }
  // Where each module is come into, on the line before its corners are rounded: a doorway is never one.
  const smooth = line.length > 2 ? rounded(line) : line;
  const far = [0];
  for (let i = 1; i < smooth.length; i++) far.push(far[i - 1]! + long(smooth[i - 1]!, smooth[i]!));
  let after = 0;
  const through = [{ id: from.id, from: 0 }];
  for (const e of enters) {
    let best = after;
    for (let i = after; i < smooth.length; i++) if (long(smooth[i]!, e.at) < long(smooth[best]!, e.at)) best = i;
    after = best;
    through.push({ id: e.id, from: far[best]! });
  }
  return { line: smooth, far, through };
}

/** The place `s` along a way. */
export function along({ line, far }: Way, s: number): Point {
  if (line.length === 1 || s <= 0) return line[0]!;
  let i = 1;
  while (i < line.length - 1 && far[i]! < s) i++;
  const [a, b] = [line[i - 1]!, line[i]!];
  const u = Math.max(0, Math.min(1, (s - far[i - 1]!) / (far[i]! - far[i - 1]! || 1)));
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
}
/** How long a way is. */
export const lengthOf = ({ far }: Way): number => far[far.length - 1]!;
