import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetStored, readList, readRecord, readStored, remember, remembered, store, storedKeys, writeStored } from "./browserStore";

/** A browser storage holding these values. */
function storage(kept: Record<string, string> = {}) {
  vi.stubGlobal("localStorage", {
    get length() {
      return Object.keys(kept).length;
    },
    key: (i: number) => Object.keys(kept)[i] ?? null,
    getItem: (k: string) => kept[k] ?? null,
    setItem: (k: string, v: string) => void (kept[k] = v),
    removeItem: (k: string) => void delete kept[k],
  });
  return kept;
}
const refuse = () => {
  throw new Error("blocked");
};
const full = (name: string) => () => {
  throw Object.assign(new Error(name), { name });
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
    expect(store("a", "1")).toBe("blocked");
    expect(storedKeys()).toEqual([]);
  });

  it("tells a full storage from a blocked one (#355), in Firefox's words too", () => {
    storage();
    expect(store("a", "1")).toBe("kept");
    for (const name of ["QuotaExceededError", "NS_ERROR_DOM_QUOTA_REACHED"]) {
      vi.stubGlobal("localStorage", { setItem: full(name) });
      expect(store("a", "2"), name).toBe("full");
      expect(writeStored("a", "2")).toBe(false);
    }
  });

  it("remembers what isn't a save for the visit, even when it can't be kept (#360)", () => {
    const kept = storage();
    remember("seen", '{"1":1}');
    expect(kept).toEqual({ seen: '{"1":1}' });
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: full("QuotaExceededError") });
    remember("seen", '{"1":1,"2":1}');
    expect(readRecord("seen")).toEqual({ "1": 1, "2": 1 });
    // What a save asks for is only ever what's really there.
    expect(readStored("seen")).toBeNull();
    // With room again, it's the browser's once more.
    const later = storage();
    remember("seen", '{"3":1}');
    expect(later).toEqual({ seen: '{"3":1}' });
    later.seen = '{"4":1}';
    expect(remembered("seen")).toBe('{"4":1}');
  });

  it("lists what's kept in it", () => {
    storage({ b: "2", a: "1" });
    expect(storedKeys().sort()).toEqual(["a", "b"]);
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
});

describe("the desktop version's files (#404)", () => {
  /** Files holding these, in place of storage; `takes` is what becomes of a write. */
  function files(kept: Record<string, string> = {}, takes: "kept" | "full" = "kept") {
    const settle = vi.fn(() => true);
    vi.stubGlobal("desktop", { files: { all: () => ({ ...kept }), write: (k: string, v: string) => (takes === "kept" && (kept[k] = v), takes), forget: (k: string) => void delete kept[k], settle } });
    return { kept, settle };
  }

  it("are used in place of a browser's storage", () => {
    const old = storage();
    const { kept } = files({ "orbitwright.a": "1" });
    expect(readStored("orbitwright.a")).toBe("1");
    expect(store("orbitwright.b", "2")).toBe("kept");
    expect(storedKeys()).toEqual(["orbitwright.a", "orbitwright.b"]);
    forgetStored("orbitwright.a");
    expect(readStored("orbitwright.a")).toBeNull();
    expect(kept).toEqual({ "orbitwright.b": "2" });
    expect(old).toEqual({});
  });

  it("keep what was there when a new one doesn't fit", () => {
    storage();
    files({ "orbitwright.a": "1" }, "full");
    expect(store("orbitwright.a", "2")).toBe("full");
    expect(readStored("orbitwright.a")).toBe("1");
  });

  it("take in what the first desktop versions kept in storage, once", () => {
    const old = storage({ "orbitwright.game.x": "old", "orbitwright.zoom": "2", other: "theirs" });
    const { kept } = files({ "orbitwright.zoom": "3" });
    expect(readStored("orbitwright.game.x")).toBe("old");
    expect(kept).toEqual({ "orbitwright.zoom": "3", "orbitwright.game.x": "old" });
    expect(old).toEqual({ other: "theirs" });
  });

  it("leave storage alone until everything is safe in files", () => {
    const old = storage({ "orbitwright.zoom": "2" });
    files().settle.mockReturnValue(false);
    expect(readStored("orbitwright.zoom")).toBe("2");
    expect(old).toEqual({ "orbitwright.zoom": "2" });
  });
});
