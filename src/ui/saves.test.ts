// Campaign backups in the browser's storage (#225), with storage stood in for by a map.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { advance, createCampaign, TICKS_PER_ORBIT, type Station } from "../sim";
import { readBackups, writeAutosave } from "./saves";

beforeEach(() => {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
});
afterEach(() => {
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

const atOrbit = (station: Station, orbit: number) => advance(station, (orbit - 1) * TICKS_PER_ORBIT - station.tick + 1);

describe("campaign backups (#225)", () => {
  it("belong to their own campaign: another one's aren't offered", () => {
    const first = createCampaign(1);
    writeAutosave(first);
    writeAutosave(atOrbit(first, 2));
    const other = atOrbit(createCampaign(2), 3);
    writeAutosave(other);
    expect(readBackups(2).map((b) => b.orbit)).toEqual([3]);
    expect(readBackups(1).map((b) => b.orbit)).toEqual([]);
  });

  it("going back to an earlier orbit drops the backups after it, so orbits don't repeat", () => {
    const s = createCampaign(1);
    writeAutosave(s);
    const two = atOrbit(s, 2);
    writeAutosave(two);
    writeAutosave(atOrbit(two, 3));
    // Restored to orbit 2, and played on from there.
    writeAutosave(advance(two, 5));
    expect(readBackups(1).map((b) => b.orbit)).toEqual([1, 2]);
  });
});
