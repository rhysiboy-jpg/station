// The max-flow solver carries each search on from the last one (#262). It must
// push along exactly the paths a fresh search each time would, so that every
// flow is the same to the last bit: savegames and replays depend on it.
import { describe, expect, it } from "vitest";
import { FLOW_EPSILON, FlowGraph, type ArcHandle } from "./flow";

interface PlainArc {
  to: number;
  capacity: number;
  flow: number;
  back: PlainArc;
}

/** The same solver with nothing carried over: a fresh breadth-first search for every path. */
class PlainGraph {
  readonly arcs: PlainArc[][];
  /** How many paths it pushed along. */
  paths = 0;
  constructor(nodes: number) {
    this.arcs = Array.from({ length: nodes }, () => []);
  }
  add(from: number, to: number, forward: number, backward: number): PlainArc {
    const arc = { to, capacity: forward, flow: 0 } as PlainArc;
    arc.back = { to: from, capacity: backward, flow: 0, back: arc };
    this.arcs[from]!.push(arc);
    this.arcs[to]!.push(arc.back);
    return arc;
  }
  augment(source: number, sink: number): number {
    let total = 0;
    for (;;) {
      const into = new Map<number, PlainArc>();
      const queue = [source];
      for (let head = 0; head < queue.length && !into.has(sink); head++) {
        for (const arc of this.arcs[queue[head]!]!) {
          if (arc.to === source || into.has(arc.to) || arc.capacity - arc.flow <= FLOW_EPSILON) continue;
          into.set(arc.to, arc);
          queue.push(arc.to);
        }
      }
      if (!into.has(sink)) return total;
      const path: PlainArc[] = [];
      for (let node = sink; node !== source; node = path[path.length - 1]!.back.to) path.push(into.get(node)!);
      const push = path.reduce((least, arc) => Math.min(least, arc.capacity - arc.flow), Infinity);
      for (const arc of path) {
        arc.flow += push;
        arc.back.flow -= push;
      }
      total += push;
      this.paths++;
    }
  }
}

function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

describe("carrying a search on from the last (#262)", () => {
  it("gives every arc the flow a fresh search each time does, to the last bit", () => {
    let paths = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const next = random(seed);
      const nodes = 4 + Math.floor(next() * 30);
      const fast = new FlowGraph(nodes);
      const plain = new PlainGraph(nodes);
      const arcs: { fast: ArcHandle; plain: PlainArc }[] = [];
      // Some capacities repeat, so several arcs on a path fill at once.
      const capacity = () => (next() < 0.3 ? 1 + Math.floor(next() * 3) : next() * 10);
      const add = (from: number, to: number, twoWay: boolean) => {
        const c = capacity();
        arcs.push({ fast: twoWay ? fast.addTwoWay(from, to, c) : fast.addArc(from, to, c), plain: plain.add(from, to, c, twoWay ? c : 0) });
      };
      // 0 is the source and 1 the sink, as power and heat have them.
      for (let i = 2; i < nodes; i++) {
        if (i > 2) add(i, 2 + Math.floor(next() * (i - 2)), true);
        if (next() < 0.5) add(0, i, false);
        if (next() < 0.5) add(i, 1, false);
        if (next() < 0.3) add(i, 2 + Math.floor(next() * (nodes - 2)), true);
      }
      // Solved again with some capacities raised, as batteries and larger shares do.
      for (let round = 0; round < 4; round++) {
        expect(fast.augment(0, 1)).toBe(plain.augment(0, 1));
        expect(arcs.map((a) => fast.flow(a.fast))).toEqual(arcs.map((a) => a.plain.flow));
        for (const a of arcs) {
          if (next() > 0.3) continue;
          a.plain.capacity += next() * 5;
          fast.setCapacity(a.fast, a.plain.capacity);
        }
      }
      paths += plain.paths;
    }
    // Enough paths a graph that searches really are carried on.
    expect(paths).toBeGreaterThan(300 * 5);
  });
});
