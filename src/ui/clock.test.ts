// One controller for speed, pause and Skip to next (#224).
import { describe, expect, it } from "vitest";
import { clock } from "./clock";
import { SKIP_SPEED } from "./skip";

describe("the clock", () => {
  it("starts at 1×, and the speed buttons set the speed", () => {
    const c = clock();
    expect(c.speed()).toBe(1);
    expect(c.choose(3)).toBe(3);
  });

  it("Space resumes the speed paused from, however it was paused", () => {
    const c = clock();
    c.choose(10);
    c.choose(0);
    expect(c.togglePause()).toBe(10);
    expect(c.togglePause()).toBe(0);
    expect(c.togglePause()).toBe(10);
  });

  it("Space while skipping pauses, and resumes the speed the skip began from", () => {
    const c = clock();
    c.choose(3);
    expect(c.startSkip()).toBe(SKIP_SPEED);
    expect(c.togglePause()).toBe(0);
    expect(c.skipping()).toBe(false);
    expect(c.togglePause()).toBe(3);
  });

  it("a pop-up that must be answered pauses, and the earlier speed comes back once it's closed", () => {
    const c = clock();
    c.choose(3);
    expect(c.hold("attitude")).toBe(0);
    expect(c.release("attitude")).toBe(3);
  });

  it("stays paused until every pop-up holding it is closed", () => {
    const c = clock();
    c.choose(10);
    c.hold("briefing");
    c.hold("decisions");
    expect(c.release("briefing")).toBe(0);
    expect(c.release("decisions")).toBe(10);
  });

  it("holding twice for the same pop-up is one hold", () => {
    const c = clock();
    c.choose(3);
    c.hold("roles");
    c.hold("roles");
    expect(c.release("roles")).toBe(3);
  });

  it("a pop-up opened while paused by hand leaves it paused once closed", () => {
    const c = clock();
    c.choose(3);
    c.choose(0);
    c.hold("shelter");
    expect(c.release("shelter")).toBe(0);
    expect(c.togglePause()).toBe(3);
  });

  it("a speed chosen while a pop-up holds it stands, and closing the pop-up leaves it", () => {
    const c = clock();
    c.choose(1);
    c.hold("attitude");
    expect(c.choose(10)).toBe(10);
    expect(c.release("attitude")).toBe(10);
  });

  it("a pop-up opened while skipping ends the skip, and the speed before it comes back", () => {
    const c = clock();
    c.choose(3);
    c.startSkip();
    expect(c.hold("decisions")).toBe(0);
    expect(c.skipping()).toBe(false);
    expect(c.release("decisions")).toBe(3);
  });

  it("says whether a pop-up holds it, for Skip to next", () => {
    const c = clock();
    expect(c.held()).toBe(false);
    c.hold("briefing");
    expect(c.held()).toBe(true);
    c.release("briefing");
    expect(c.held()).toBe(false);
  });

  it("a skip ends back at the speed it began from", () => {
    const c = clock();
    c.choose(3);
    c.startSkip();
    expect(c.endSkip()).toBe(3);
    expect(c.endSkip()).toBeNull();
  });

  it("an alarm only slows it, and Space after a fire's pause resumes the speed before", () => {
    const c = clock();
    c.choose(10);
    expect(c.alarm(1)).toBe(1);
    expect(c.alarm(3)).toBe(1);
    expect(c.alarm(0)).toBe(0);
    expect(c.togglePause()).toBe(1);
  });

  it("forgets its holds and skip for a different station", () => {
    const c = clock();
    c.choose(3);
    c.hold("briefing");
    c.reset();
    expect(c.held()).toBe(false);
    expect(c.speed()).toBe(0);
    expect(c.release("briefing")).toBe(0);
  });
});
