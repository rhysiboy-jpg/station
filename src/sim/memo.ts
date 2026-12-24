// Remembering what's been worked out about a station. A station is never
// changed in place (every step and command makes a new one), so anything
// worked out from one station value stays true for it: it can be kept and
// handed out again, until the station it came from is forgotten.

/** A remembered answer, and a way to hand it one worked out elsewhere, on another thread (#318). */
export type Remembered<K extends object, V> = ((key: K) => V) & { know: (key: K, value: V) => void };

/** Keeps `compute`'s answer for each object it's asked about, for as long as that object lives. */
export function remembered<K extends object, V>(compute: (key: K) => V): Remembered<K, V> {
  const kept = new WeakMap<K, V>();
  const get = (key: K): V => {
    if (kept.has(key)) return kept.get(key) as V;
    const value = compute(key);
    kept.set(key, value);
    return value;
  };
  return Object.assign(get, { know: (key: K, value: V) => void kept.set(key, value) });
}

/** Keeps answers per object and per name, for work that takes a further argument (a resource, a network). */
export function rememberedBy<K extends object, V>(): (key: K, name: string, compute: () => V) => V {
  const kept = new WeakMap<K, Map<string, V>>();
  return (key, name, compute) => {
    let names = kept.get(key);
    if (!names) {
      names = new Map();
      kept.set(key, names);
    }
    if (names.has(name)) return names.get(name) as V;
    const value = compute();
    names.set(name, value);
    return value;
  };
}

/**
 * Keeps answers by a key worked out from the argument, for work that depends
 * on only part of it (a layout, whatever else changed): the most recent
 * `limit` keys are kept.
 */
export function rememberedByKey<A, V>(keyOf: (arg: A) => string, compute: (arg: A) => V, limit = 32): (arg: A) => V {
  const kept = new Map<string, V>();
  return (arg) => {
    const key = keyOf(arg);
    const known = kept.get(key);
    if (known !== undefined) return known;
    const value = compute(arg);
    kept.set(key, value);
    if (kept.size > limit) kept.delete(kept.keys().next().value as string);
    return value;
  };
}

/**
 * Keeps answers per seed (#228), for work done once a campaign: the most recent `limit` seeds, so
 * starting many campaigns, or a test running hundreds of seeds, doesn't grow it without end.
 */
export function rememberedBySeed<V>(compute: (seed: number) => V, limit = 8): ((seed: number) => V) & { size: () => number } {
  const kept = new Map<number, V>();
  const get = (seed: number) => {
    if (kept.has(seed)) return kept.get(seed) as V;
    const value = compute(seed);
    kept.set(seed, value);
    if (kept.size > limit) kept.delete(kept.keys().next().value as number);
    return value;
  };
  return Object.assign(get, { size: () => kept.size });
}
