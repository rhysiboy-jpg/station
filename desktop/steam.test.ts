import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import koffi from "koffi";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { connect, startedFor } from "./steam";

describe("whether Steam started the game", () => {
  it("is so only when Steam names a game", () => {
    expect(startedFor({ SteamAppId: "480" })).toBe(480);
    for (const env of [{}, { SteamAppId: "" }, { SteamAppId: "0" }, { SteamAppId: "no" }]) expect(startedFor(env)).toBeNull();
  });
});

// Built from C, so this runs where there's a compiler for it: CI, and the cloud container.
describe.skipIf(process.platform !== "linux" || spawnSync("gcc", ["--version"]).error)("Steam, with a stand-in for its library", () => {
  const folder = mkdtempSync(join(tmpdir(), "steam-"));
  const library = join(folder, "libsteam_api.so");
  const log = join(folder, "asked.txt");
  const env = { SteamAppId: "480" };
  const set = (refuse: boolean): void => void koffi.load(library).func("FakeSteam_Set", "void", ["str", "bool"])(log, refuse);
  beforeAll(() => {
    execFileSync("gcc", ["-shared", "-fPIC", "-o", library, join(import.meta.dirname, "fakeSteam.c")]);
    set(false);
  });
  afterAll(() => {
    rmSync(folder, { recursive: true });
  });

  it("isn't touched when Steam didn't start the game", () => {
    expect(connect(library, {})).toBeNull();
    expect(existsSync(log)).toBe(false);
  });

  it("is done without when its library is missing or Steam refuses", () => {
    const said: string[] = [];
    const say = (words: string) => said.push(words);
    expect(connect(join(folder, "missing.so"), env, say)).toBeNull();
    set(true);
    expect(connect(library, env, say)).toBeNull();
    expect(said[0]).toContain("Steam couldn't be used");
    expect(said[1]).toBe("Steam refused: Steam isn't running. Cannot create IPC pipe");
  });

  it("tells of the overlay, and changes achievements once Steam has sent them", async () => {
    set(false);
    const said: string[] = [];
    const steam = connect(library, env, (words) => said.push(words))!;
    expect(steam.appId).toBe(480);
    expect(steam.overlayReady()).toBe(false);
    steam.forget("TEST");
    steam.unlock("TEST", "OTHER");
    await vi.waitFor(() => expect(said).toContain("overlay closed"), { timeout: 5000 });
    expect(steam.overlayReady()).toBe(true);
    steam.close();
    expect(readFileSync(log, "utf8").trim().split("\n")).toEqual(["init", "clear TEST", "set TEST", "set OTHER", "shutdown"]);
    expect(said).toEqual(["connected to Steam as game 480", "achievements received", "forget TEST: sent", "unlock TEST: sent", "unlock OTHER: sent", "achievement kept by Steam", "achievement kept by Steam", "overlay opened", "overlay closed"]);
  });
});
