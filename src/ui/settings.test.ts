import { afterEach, describe, expect, it, vi } from "vitest";
import { choose, EARTH_DETAIL, HINTS, isOn, LOOK, NAMES, SETTINGS, settingNow } from "./settings";

const storage = (kept: Record<string, string>) => vi.stubGlobal("localStorage", { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v) });
afterEach(() => vi.unstubAllGlobals());

describe("the settings (#359)", () => {
  it("are what they usually are until chosen, or if what's kept isn't one of their choices", () => {
    storage({ [LOOK.key]: "toString" });
    expect(settingNow(LOOK)).toBe("illustrated");
    expect([isOn(HINTS), isOn(NAMES)]).toEqual([true, false]);
  });

  it("read what this browser kept, under the names it always has", () => {
    storage({ "orbitwright.look": "schematic", "orbitwright.names": "on", "orbitwright.hints": "off" });
    expect(settingNow(LOOK)).toBe("schematic");
    expect([isOn(HINTS), isOn(NAMES)]).toEqual([false, true]);
  });

  it("keep a choice, which holds for this visit even when the browser won't", () => {
    const kept: Record<string, string> = {};
    storage(kept);
    choose(LOOK, "schematic");
    expect(kept).toEqual({ "orbitwright.look": "schematic" });
    expect(settingNow(LOOK)).toBe("schematic");
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: () => {
        throw new Error("blocked");
      },
    });
    choose(EARTH_DETAIL, "low");
    expect(settingNow(EARTH_DETAIL)).toBe("low");
  });

  it("each have a name, a place to be kept and a usual choice of their own", () => {
    const all = Object.values(SETTINGS).flat();
    for (const field of ["key", "name", "what"] as const) expect(new Set(all.map((s) => s[field])).size).toBe(all.length);
    for (const { choices, usual, name } of all) expect(Object.keys(choices), name).toContain(usual);
  });
});
