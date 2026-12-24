import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetStored, readList, readOn, readRecord, readStored, writeOn, writeStored } from "./browserStore";

/** A browser storage holding these values. */
function storage(kept: Record<string, string> = {}) {
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kept[k] ?? null,
    setItem: (k: string, v: string) => void (kept[k] = v),
    removeItem: (k: string) => void delete kept[k],
  });
  return kept;
}
const refuse = () => {
  throw new Error("blocked");
};
afterEach(() => vi.unstubAllGlobals());

describe("this browser's storage", () => {
  it("keeps, reads and forgets a value", () => {
    storage();
    expect(readStored("a")).toBeNull();
    expect(writeStored("a", "1")).toBe(true);
    expect(readStored("a")).toBe("1");
    forgetStored("a");
    expect(readStored("a")).toBeNull();
  });

  it("does nothing when it's blocked, and says a write failed", () => {
    vi.stubGlobal("localStorage", { getItem: refuse, setItem: refuse, removeItem: refuse });
    expect(readStored("a")).toBeNull();
    expect(writeStored("a", "1")).toBe(false);
    expect(() => forgetStored("a")).not.toThrow();
    expect(readRecord("a")).toEqual({});
    expect(readOn("a")).toBe(true);
  });

  it("reads records and lists, and nothing from what isn't one", () => {
    storage({ record: '{"a":1}', list: "[1,2]", broken: "{", none: "null", word: '"x"' });
    expect(readRecord("record")).toEqual({ a: 1 });
    expect(readList("list")).toEqual([1, 2]);
    for (const k of ["broken", "none", "word", "missing"]) {
      expect(readRecord(k)).toEqual({});
      expect(readList(k)).toEqual([]);
    }
    expect(readRecord("list")).toEqual({});
    expect(readList("record")).toEqual([]);
  });

  it("has a setting on unless it was turned off", () => {
    storage();
    expect(readOn("s")).toBe(true);
    writeOn("s", false);
    expect(readOn("s")).toBe(false);
  });
});
