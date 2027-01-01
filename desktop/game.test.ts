import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fileFor, isGame, opensOutside, POLICY, typeOf } from "./game";

const FOLDER = join("/", "games", "station", "game");

describe("what the desktop version opens", () => {
  it("serves the game's own files", () => {
    expect(fileFor("app://game/", FOLDER)).toBe(join(FOLDER, "index.html"));
    expect(fileFor("app://game/index.html?x=1#y", FOLDER)).toBe(join(FOLDER, "index.html"));
    expect(fileFor("app://game/assets/a%20b.js", FOLDER)).toBe(join(FOLDER, "assets", "a b.js"));
  });

  it("serves nothing outside the game's folder", () => {
    for (const url of ["app://game/..%2f..%2fsecret", "app://game/%2e%2e/%2e%2e/secret", "app://game/a/..%2f..%2f..%2fgame-other/x", "app://game/..%5c..%5csecret", "app://game/a%00b"]) {
      const file = fileFor(url, FOLDER);
      expect(file === null || file.startsWith(FOLDER), url).toBe(true);
    }
    expect(fileFor("app://other/index.html", FOLDER)).toBeNull();
    expect(fileFor("https://example.com/index.html", FOLDER)).toBeNull();
    expect(fileFor("app://game/%E0%A4%A", FOLDER)).toBeNull();
  });

  it("never lets the window show another site", () => {
    expect(isGame("app://game/index.html")).toBe(true);
    for (const url of ["https://example.com/", "app://game.example.com/", "app://gamer/", "file:///etc/passwd", "about:blank"]) expect(isGame(url), url).toBe(false);
  });

  it("hands only secure web links to the player's browser", () => {
    expect(opensOutside("https://example.com/")).toBe(true);
    for (const url of ["http://example.com/", "file:///c:/windows/system32/calc.exe", "ms-settings:", "javascript:alert(1)", "app://game/", "nonsense"]) expect(opensOutside(url), url).toBe(false);
  });

  it("lets the page load nothing from the internet", () => {
    expect(POLICY).not.toMatch(/https?:|\*/);
    expect(POLICY).toContain("default-src 'none'");
  });

  it("names the kind of every file the game ships", () => {
    for (const end of ["html", "js", "css", "txt", "png", "jpg", "woff2", "ogg", "mp3"]) expect(typeOf(`a.${end}`), end).not.toBe("application/octet-stream");
  });
});
