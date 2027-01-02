import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keeper, placeOf } from "./keeper";

let folder: string;
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "kept-"))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));
const inSaves = () => readdirSync(join(folder, "saves")).sort();

describe("where things are kept", () => {
  it("puts what the player has done apart from what suits this computer", () => {
    for (const key of ["game.a1", "game.a1.orbit.3", "games", "bests", "campaignBests", "achievements", "tour"]) expect(placeOf(`orbitwright.${key}`)).toBe(join("saves", `${key}.json`));
    for (const key of ["earthDetail", "volumeMusic", "zoom", "gamesomething"]) expect(placeOf(`orbitwright.${key}`)).toBe(join("settings", `${key}.txt`));
  });
  it("takes no key that could lead anywhere else", () => {
    for (const key of ["", "game", "orbitwright.", "orbitwright...", "orbitwright.../x", "orbitwright.game./../x", "orbitwright.a\\b", "orbitwright.C:", "orbitwright.a\0", `orbitwright.${"a".repeat(200)}`]) expect(placeOf(key), key).toBeNull();
  });
});

describe("keeping files", () => {
  it("has them again next time, and only them", () => {
    const files = keeper(folder);
    expect(files.write("orbitwright.games", "[1]")).toBe("kept");
    expect(files.write("orbitwright.games", "[2]")).toBe("kept");
    expect(files.write("orbitwright.zoom", "é 2")).toBe("kept");
    expect(files.write("other", "x")).toBe("blocked");
    expect(files.settle()).toBe(true);
    writeFileSync(join(folder, "saves", "desktop.ini"), "x");
    expect(keeper(folder).all()).toEqual({ "orbitwright.games": "[2]", "orbitwright.zoom": "é 2" });
  });

  it("puts each in place by itself, leaving nothing behind", async () => {
    const files = keeper(folder);
    for (let n = 1; n <= 20; n++) files.write("orbitwright.game.a", String(n));
    await vi.waitFor(() => expect(inSaves()).toEqual(["game.a.json"]));
    expect(readFileSync(join(folder, "saves", "game.a.json"), "utf8")).toBe("20");
  });

  it("keeps the last whole version when the program stops in the middle of writing", () => {
    const files = keeper(folder);
    files.write("orbitwright.game.a", "whole");
    files.settle();
    // As a power cut leaves it: the next version only half written.
    writeFileSync(join(folder, "saves", "game.a.json.7.new"), "ha");
    expect(keeper(folder).all()).toEqual({ "orbitwright.game.a": "whole" });
    expect(inSaves()).toEqual(["game.a.json"]);
  });

  it("forgets, even what was still being written", async () => {
    const files = keeper(folder);
    files.write("orbitwright.game.a", "1");
    files.settle();
    files.write("orbitwright.game.a", "2");
    files.forget("orbitwright.game.a");
    expect(files.settle()).toBe(true);
    await new Promise((done) => setTimeout(done, 50));
    expect(inSaves()).toEqual([]);
  });

  it("says when it can't, and leaves what was there", () => {
    writeFileSync(join(folder, "saves"), "in the way");
    const files = keeper(folder);
    expect(files.write("orbitwright.games", "x")).toBe("blocked");
    expect(files.write("orbitwright.zoom", "1")).toBe("kept");
    expect(files.all()).toEqual({});
    files.settle();
    expect(files.all()).toEqual({ "orbitwright.zoom": "1" });
  });

  it("says when one couldn't be put in place", () => {
    const files = keeper(folder);
    mkdirSync(join(folder, "settings", "zoom.txt", "in the way"), { recursive: true });
    files.write("orbitwright.zoom", "1");
    expect(files.settle()).toBe(false);
  });
});
