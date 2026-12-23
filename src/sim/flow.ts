// A small max-flow solver for routing resources through connections (connection
// bottlenecks). Station graphs are tiny, so plain Edmonds-Karp is plenty; it
// is deterministic because every search visits arcs in the order they were added.

/** Room left on an arc below this counts as none. */
export const FLOW_EPSILON = 1e-9;
const EPSILON = FLOW_EPSILON;

interface Arc {
  to: number;
  capacity: number;
  flow: number;
  /** Index of the paired arc in `to`'s list. */
  pair: number;
}

export class FlowGraph {
  private readonly arcs: Arc[][];

  constructor(nodes: number) {
    this.arcs = Array.from({ length: nodes }, () => []);
  }

  /** A one-way arc. Returns a handle for reading or changing it later. */
  addArc(from: number, to: number, capacity: number): ArcHandle {
    return this.add(from, to, capacity, 0);
  }

  /** A two-way pair of arcs that carries at most `capacity` in either direction (net). */
  addTwoWay(a: number, b: number, capacity: number): ArcHandle {
    return this.add(a, b, capacity, capacity);
  }

  private add(from: number, to: number, forward: number, backward: number): ArcHandle {
    const fromArcs = this.arcs[from] as Arc[];
    const toArcs = this.arcs[to] as Arc[];
    fromArcs.push({ to, capacity: forward, flow: 0, pair: toArcs.length });
    toArcs.push({ to: from, capacity: backward, flow: 0, pair: fromArcs.length - 1 });
    return { node: from, index: fromArcs.length - 1 };
  }

  /** Net flow along an arc or two-way pair, in its added direction (negative: the other way). */
  flow(handle: ArcHandle): number {
    return this.arc(handle).flow;
  }

  capacity(handle: ArcHandle): number {
    return this.arc(handle).capacity;
  }

  setCapacity(handle: ArcHandle, capacity: number): void {
    this.arc(handle).capacity = capacity;
  }

  /** True when no more can pass along the arc in its added direction. */
  saturated(handle: ArcHandle): boolean {
    const arc = this.arc(handle);
    return arc.capacity - arc.flow <= EPSILON;
  }

  private arc(handle: ArcHandle): Arc {
    return (this.arcs[handle.node] as Arc[])[handle.index] as Arc;
  }

  /** Pushes as much more as possible from `source` to `sink`, keeping existing flow. Returns the extra. */
  augment(source: number, sink: number): number {
    let total = 0;
    let found = this.shortestPath(source, sink);
    while (found) {
      const { prevNode, prevArc } = this;
      let push = Infinity;
      for (let node = sink; node !== source; ) {
        const from = prevNode[node] as number;
        const arc = (this.arcs[from] as Arc[])[prevArc[node] as number] as Arc;
        push = Math.min(push, arc.capacity - arc.flow);
        node = from;
      }
      /** The node the full arc nearest the source leads to. */
      let blocked = -1;
      for (let node = sink; node !== source; ) {
        const from = prevNode[node] as number;
        const arc = (this.arcs[from] as Arc[])[prevArc[node] as number] as Arc;
        arc.flow += push;
        ((this.arcs[arc.to] as Arc[])[arc.pair] as Arc).flow -= push;
        if (arc.capacity - arc.flow <= EPSILON) blocked = node;
        node = from;
      }
      total += push;
      found = blocked === -1 ? this.shortestPath(source, sink) : this.nextPath(sink, blocked);
    }
    return total;
  }

  /** Nodes reachable from `source` through arcs with room left: the source side of a minimum cut. */
  reachable(source: number): Set<number> {
    const seen = new Set([source]);
    const queue = [source];
    for (let head = 0; head < queue.length; head++) {
      for (const arc of this.arcs[queue[head] as number] as Arc[]) {
        if (!seen.has(arc.to) && arc.capacity - arc.flow > EPSILON) {
          seen.add(arc.to);
          queue.push(arc.to);
        }
      }
    }
    return seen;
  }

  /** Nodes that can still push flow on to `target` through arcs with room left. */
  reaching(target: number): Set<number> {
    const into = new Map<number, number[]>();
    this.arcs.forEach((list, node) => {
      for (const arc of list) {
        if (arc.capacity - arc.flow <= EPSILON) continue;
        const froms = into.get(arc.to);
        if (froms) froms.push(node);
        else into.set(arc.to, [node]);
      }
    });
    const seen = new Set([target]);
    const queue = [target];
    for (let head = 0; head < queue.length; head++) {
      for (const from of into.get(queue[head] as number) ?? []) {
        if (!seen.has(from)) {
          seen.add(from);
          queue.push(from);
        }
      }
    }
    return seen;
  }

  /** Every arc's flow, to put back later with `setFlows` (#184). */
  flows(): Float64Array {
    let n = 0;
    for (const list of this.arcs) n += list.length;
    const out = new Float64Array(n);
    let i = 0;
    for (const list of this.arcs) for (const arc of list) out[i++] = arc.flow;
    return out;
  }

  /** Puts back flows saved with `flows`, or clears every arc's flow when given none. */
  setFlows(saved?: Float64Array): void {
    let i = 0;
    for (const list of this.arcs) for (const arc of list) arc.flow = saved ? (saved[i++] as number) : 0;
  }

  /**
   * Marks where the graph is now, to roll back to with `rollback` after trying
   * something (#185): cheaper than a `clone`, as nothing is copied but the
   * numbers.
   */
  checkpoint(): Checkpoint {
    const lengths = new Int32Array(this.arcs.length);
    let n = 0;
    this.arcs.forEach((list, node) => {
      lengths[node] = list.length;
      n += list.length;
    });
    const flows = new Float64Array(n);
    const capacities = new Float64Array(n);
    let i = 0;
    for (const list of this.arcs) {
      for (const arc of list) {
        flows[i] = arc.flow;
        capacities[i++] = arc.capacity;
      }
    }
    return { lengths, flows, capacities };
  }

  /** Back to a checkpoint: arcs added since are dropped, and every flow and capacity is as it was. */
  rollback(to: Checkpoint): void {
    let i = 0;
    this.arcs.forEach((list, node) => {
      list.length = to.lengths[node] as number;
      for (const arc of list) {
        arc.flow = to.flows[i] as number;
        arc.capacity = to.capacities[i++] as number;
      }
    });
  }

  /** A copy to try things on without disturbing this one. */
  clone(): FlowGraph {
    const copy = new FlowGraph(0);
    (copy as unknown as { arcs: Arc[][] }).arcs.push(...this.arcs.map((list) => list.map((arc) => ({ ...arc }))));
    return copy;
  }

  // The breadth-first search's working space, reused from search to search
  // (#183): each node's arc in (by the node it's from and its index there),
  // a stamp marking the nodes this search has seen, and
  // the order it found them in, with each one's place in it.
  private prevNode = new Int32Array(0);
  private prevArc = new Int32Array(0);
  private seenAt = new Uint32Array(0);
  private queue = new Int32Array(0);
  private place = new Int32Array(0);
  private queued = 0;
  private stamp = 0;

  /** Finds a shortest path with room left from `source` to `sink`, leaving it in `prevNode`/`prevArc`. False if there's none. */
  private shortestPath(source: number, sink: number): boolean {
    const n = this.arcs.length;
    if (this.seenAt.length < n) {
      this.prevNode = new Int32Array(n);
      this.prevArc = new Int32Array(n);
      this.seenAt = new Uint32Array(n);
      this.queue = new Int32Array(n);
      this.place = new Int32Array(n);
      this.stamp = 0;
    }
    if (++this.stamp === 0xffffffff) {
      this.seenAt.fill(0);
      this.stamp = 1;
    }
    this.seenAt[source] = this.stamp;
    this.queue[0] = source;
    this.place[source] = 0;
    return this.search(sink, 0, 0, 1);
  }

  /**
   * The next shortest path after pushing along the last one, which filled the
   * arc into `blocked` (the first it filled). Up to that arc a fresh search
   * would find the same nodes in the same order: the arcs before it on the path
   * still have room, and the ones the push opened lead back to nodes already
   * seen. So the search carries on from there, and finds the path a fresh one
   * would (#262).
   */
  private nextPath(sink: number, blocked: number): boolean {
    const { queue, place, seenAt } = this;
    const from = place[blocked] as number;
    for (let i = from; i < this.queued; i++) seenAt[queue[i] as number] = 0;
    return this.search(sink, place[this.prevNode[blocked] as number] as number, (this.prevArc[blocked] as number) + 1, from);
  }

  /** Searches on from the node at `head` in the queue, starting at its arc `first`. */
  private search(sink: number, head: number, first: number, tail: number): boolean {
    const { prevNode, prevArc, seenAt, queue, place, stamp } = this;
    let index = first;
    for (; head < tail; head++, index = 0) {
      const node = queue[head] as number;
      const list = this.arcs[node] as Arc[];
      for (; index < list.length; index++) {
        const arc = list[index] as Arc;
        if (seenAt[arc.to] === stamp || arc.capacity - arc.flow <= EPSILON) continue;
        seenAt[arc.to] = stamp;
        prevNode[arc.to] = node;
        prevArc[arc.to] = index;
        place[arc.to] = tail;
        queue[tail++] = arc.to;
      }
      if (seenAt[sink] === stamp) {
        this.queued = tail;
        return true;
      }
    }
    return false;
  }
}

export interface Checkpoint {
  lengths: Int32Array;
  flows: Float64Array;
  capacities: Float64Array;
}

export interface ArcHandle {
  node: number;
  index: number;
}

/** Something joining two nodes with a capacity, such as a connection between modules. */
export interface Limited<Id> {
  a: Id;
  b: Id;
  capacity: number;
}

/** Adds a two-way pair for each limit, mapping its ends to graph nodes. Returns the handles in order. */
export function addLimits<Id>(graph: FlowGraph, limits: Limited<Id>[], nodeOf: (id: Id) => number): ArcHandle[] {
  return limits.map((l) => graph.addTwoWay(nodeOf(l.a), nodeOf(l.b), l.capacity));
}

/**
 * Each limit's flow, and whether it lies on the cut between what the source
 * can still reach and what it can't: the limits holding flow back.
 */
export function limitFlows<Id, L extends Limited<Id>>(
  graph: FlowGraph,
  limits: L[],
  handles: ArcHandle[],
  nodeOf: (id: Id) => number,
  reach: Set<number> | undefined,
): (L & { flow: number; onCut: boolean })[] {
  return limits.map((l, i) => ({
    ...l,
    flow: graph.flow(handles[i] as ArcHandle),
    onCut: reach !== undefined && reach.has(nodeOf(l.a)) !== reach.has(nodeOf(l.b)),
  }));
}
