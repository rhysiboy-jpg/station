import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { logIn, MOST_BYTES, unnamed } from "./log";

let folder = "";
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "log-"))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));
const at = () => new Date("2027-01-02T03:04:05Z");
const read = () => readFileSync(join(folder, "logs", "log.txt"), "utf8");
const log = () => logIn(join(folder, "logs"), "D:\\Our things\\Sam Smith", at);

describe("the log", () => {
  it("says when, and what", () => {
    log().note("It stopped.\nHere.");
    expect(read()).toBe("2027-01-02 03:04:05  It stopped.\r\n    Here.\r\n");
  });

  it("never says who the player is", () => {
    for (const path of ["C:\\Users\\Sam Smith\\AppData\\a.js", "C:\\\\Users\\\\Sam Smith\\\\a.js", "file:///C:/Users/Sam%20Smith/a.js:1:2", "/home/sam/a.js", "c:\\users\\sam\\a.js"]) {
      expect(unnamed(`at ${path}`), path).not.toMatch(/sam|smith/i);
      expect(unnamed(`at ${path}`)).toMatch(/a\.js/);
    }
    log().note("ENOENT: D:\\Our things\\Sam Smith\\saves\\x.json");
    expect(read()).toContain("~\\saves\\x.json");
    expect(read()).not.toContain("Sam");
  });

  it("says the same thing once, and only so much in one run", () => {
    const one = log();
    for (let i = 0; i < 1000; i++) one.note("again");
    for (let i = 0; i < 1000; i++) one.note(`thing ${i}`);
    expect(read().match(/again/g)).toHaveLength(1);
    expect(read().split("\r\n").length).toBeLessThan(210);
  });

  it("never keeps more than two files of a set length", () => {
    log().note("first");
    for (let run = 0; run < 4; run++) {
      writeFileSync(join(folder, "logs", "log.txt"), "x".repeat(MOST_BYTES + 1));
      log().note("y".repeat(1e6));
      expect(readdirSync(join(folder, "logs")).sort()).toEqual(["log-before.txt", "log.txt"]);
      expect(statSync(join(folder, "logs", "log.txt")).size).toBeLessThan(5000);
    }
  });

  it("does nothing where nothing can be written", () => {
    writeFileSync(join(folder, "logs"), "a file");
    expect(() => log().note("x")).not.toThrow();
  });
});
