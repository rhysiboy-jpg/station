// The pause rule for Decisions (#91): pause while any Decision waits that
// isn't put off; resume at the earlier speed once none does. The clock (#224)
// pauses and resumes; the rule says when a Decision faces the player.
import { describe, expect, it } from "vitest";
import type { Decision } from "../sim";
import { clock } from "./clock";
import { pauseForDecisions } from "./pause";

const dock: Decision = { kind: "dock", id: 1 };
const a: Decision = { kind: "complication", id: 7 };
const b: Decision = { kind: "complication", id: 8 };

/** The rule and the clock, as the game runs them each frame. */
function game(speed: number) {
  const p = pauseForDecisions();
  const c = clock();
  c.choose(speed);
  const frame = (waiting: Decision[], enabled = true) => (p.update(waiting, enabled) ? c.hold("decisions") : c.release("decisions"));
  return { p, c, frame };
}

describe("pausing for Decisions", () => {
  it("pauses when one comes, and resumes at the earlier speed once it's answered", () => {
    const { frame } = game(3);
    expect(frame([])).toBe(3);
    expect(frame([a])).toBe(0);
    expect(frame([a])).toBe(0);
    expect(frame([])).toBe(3);
  });

  it("stays paused while another is still waiting", () => {
    const { frame } = game(10);
    expect(frame([a, b])).toBe(0);
    expect(frame([b])).toBe(0);
    expect(frame([])).toBe(10);
  });

  it("resumes once the rest are put off, and pauses again when one is brought back", () => {
    const { p, frame } = game(1);
    expect(frame([dock, a])).toBe(0);
    p.putOff(dock);
    expect(frame([dock, a])).toBe(0);
    p.putOff(a);
    expect(frame([dock, a])).toBe(1);
    expect(frame([dock, a])).toBe(1);
    p.bringBack(dock);
    expect(frame([dock, a])).toBe(0);
  });

  it("says which waiting Decisions are still in front of the player", () => {
    const p = pauseForDecisions();
    p.putOff(dock);
    expect(p.facing([dock, a])).toEqual([a]);
  });

  it("never pauses with the setting off", () => {
    const { frame } = game(3);
    expect(frame([a, dock], false)).toBe(3);
  });

  it("leaves a pause the player made alone, and a speed the player chose", () => {
    const { p, c, frame } = game(1);
    // Already paused by hand: answering doesn't start the game.
    c.choose(0);
    expect(frame([a])).toBe(0);
    expect(frame([])).toBe(0);
    // Paused for one, then the player presses 3×: play on, and it isn't paused again for it.
    c.choose(1);
    expect(frame([b])).toBe(0);
    p.playerChose(3, [b]);
    c.choose(3);
    expect(frame([b])).toBe(3);
    expect(frame([])).toBe(3);
  });

  it("forgets what was put off once it's answered, so a new Decision with the same id pauses", () => {
    const { p, frame } = game(1);
    p.putOff(a);
    expect(frame([a])).toBe(1);
    expect(frame([])).toBe(1);
    expect(frame([a])).toBe(0);
  });
});
