// The pause rule for Decisions (#91): pause while any Decision waits that
// isn't put off; resume at the earlier speed once none does.
import { describe, expect, it } from "vitest";
import type { Decision } from "../sim";
import { pauseForDecisions } from "./pause";

const dock: Decision = { kind: "dock", id: 1 };
const a: Decision = { kind: "complication", id: 7 };
const b: Decision = { kind: "complication", id: 8 };

describe("pausing for Decisions", () => {
  it("pauses when one comes, and resumes at the earlier speed once it's answered", () => {
    const p = pauseForDecisions();
    expect(p.update([], 3, true)).toBeNull();
    expect(p.update([a], 3, true)).toBe(0);
    expect(p.update([a], 0, true)).toBeNull();
    expect(p.update([], 0, true)).toBe(3);
  });

  it("stays paused while another is still waiting", () => {
    const p = pauseForDecisions();
    expect(p.update([a, b], 10, true)).toBe(0);
    expect(p.update([b], 0, true)).toBeNull();
    expect(p.update([], 0, true)).toBe(10);
  });

  it("resumes once the rest are put off, and pauses again when one is brought back", () => {
    const p = pauseForDecisions();
    expect(p.update([dock, a], 1, true)).toBe(0);
    p.putOff(dock);
    expect(p.update([dock, a], 0, true)).toBeNull();
    p.putOff(a);
    expect(p.update([dock, a], 0, true)).toBe(1);
    expect(p.update([dock, a], 1, true)).toBeNull();
    p.bringBack(dock);
    expect(p.update([dock, a], 1, true)).toBe(0);
  });

  it("says which waiting Decisions are still in front of the player", () => {
    const p = pauseForDecisions();
    p.putOff(dock);
    expect(p.facing([dock, a])).toEqual([a]);
  });

  it("never pauses with the setting off", () => {
    const p = pauseForDecisions();
    expect(p.update([a, dock], 3, false)).toBeNull();
  });

  it("leaves a pause the player made alone, and a speed the player chose", () => {
    const p = pauseForDecisions();
    // Already paused by hand: answering doesn't start the game.
    expect(p.update([a], 0, true)).toBeNull();
    expect(p.update([], 0, true)).toBeNull();
    // Paused for one, then the player presses 3×: play on, and it isn't paused again for it.
    expect(p.update([b], 1, true)).toBe(0);
    p.playerChose(3, [b]);
    expect(p.update([b], 3, true)).toBeNull();
    expect(p.update([], 3, true)).toBeNull();
  });

  it("forgets what was put off once it's answered, so a new Decision with the same id pauses", () => {
    const p = pauseForDecisions();
    p.putOff(a);
    expect(p.update([a], 1, true)).toBeNull();
    expect(p.update([], 1, true)).toBeNull();
    expect(p.update([a], 1, true)).toBe(0);
  });
});
