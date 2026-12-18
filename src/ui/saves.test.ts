// Campaign backups in the browser's storage (#225), with storage stood in for by a map.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { advance, canExport, createCampaign, keepsOneSave, TICKS_PER_ORBIT, type Station } from "../sim";
import { readAutosave, readBackups, readChapterSaves, writeAutosave } from "./saves";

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

describe("a Hard campaign's single save (#248)", () => {
  it("keeps no chapter-start saves and no backups, while Standard and Easy keep both", () => {
    for (const difficulty of ["easy", "standard"] as const) {
      const s = createCampaign(1, difficulty);
      writeAutosave(s);
      writeAutosave(atOrbit(s, 2));
      expect(readChapterSaves(1).map((c) => c.chapter), difficulty).toEqual([1]);
      expect(readBackups(1).map((b) => b.orbit), difficulty).toEqual([1, 2]);
    }
    const hard = createCampaign(1, "hard");
    writeAutosave(hard);
    writeAutosave(atOrbit(hard, 2));
    writeAutosave(atOrbit(hard, 3));
    expect(readChapterSaves(1)).toEqual([]);
    expect(readBackups(1)).toEqual([]);
  });

  it("clears an earlier campaign's chapter saves and backups when it starts", () => {
    const standard = createCampaign(7);
    writeAutosave(standard);
    writeAutosave(atOrbit(standard, 2));
    writeAutosave(createCampaign(7, "hard"));
    expect(readChapterSaves(7)).toEqual([]);
    expect(readBackups(7)).toEqual([]);
  });

  it("is overwritten as it plays: the autosave is the station as it is now, abandoned or not", () => {
    const later = atOrbit(createCampaign(1, "hard"), 3);
    writeAutosave(later);
    expect(readAutosave().station?.tick).toBe(later.tick);
    const abandoned: Station = { ...later, abandoned: true, abandonedBecause: "co2" };
    writeAutosave(abandoned);
    expect(readAutosave().station?.abandoned).toBe(true);
  });

  it("can't be exported until the campaign is complete; the sandbox and other campaigns always can", () => {
    const hard = createCampaign(1, "hard");
    expect(keepsOneSave(hard)).toBe(true);
    expect(canExport(hard)).toBe(false);
    expect(canExport(createCampaign(1))).toBe(true);
    // A Hard sandbox keeps no campaign, so it saves and exports as ever.
    const sandboxHard: Station = { ...hard, campaign: null };
    expect(keepsOneSave(sandboxHard)).toBe(false);
    expect(canExport(sandboxHard)).toBe(true);
    const done = { ...hard, campaign: { ...hard.campaign!, complete: { orbits: 1 } as never } };
    expect(keepsOneSave(done)).toBe(true);
    expect(canExport(done)).toBe(true);
  });
});
