import { describe, expect, it } from "vitest";
import { createEarthClock } from "./earthClock";

/** Plays at 1× for some seconds at 60 frames a second, with ticks arriving up to `late` ms late, and returns each moment shown. */
function play(clock: ReturnType<typeof createEarthClock>, seconds: number, late = 0, from = 100): number[] {
  const shown: number[] = [];
  for (let now = 0; now < seconds * 1000; now += 1000 / 60) {
    const arrival = (n: number): number => n * 100 + (n % 3) * (late / 2);
    let n = Math.floor(now / 100);
    if (arrival(n) > now) n -= 1;
    shown.push(clock.at(from + n, Math.min(1, Math.max(0, now - arrival(n)) / 100), 1, now));
  }
  return shown;
}
const steps = (shown: number[]): number[] => shown.slice(1).map((at, i) => at - shown[i]!);

describe("the moment Earth is shown at", () => {
  it("moves on evenly every frame between ticks", () => {
    for (const step of steps(play(createEarthClock(), 3))) expect(step).toBeCloseTo(1 / 6, 1);
  });

  it("doesn't jerk when ticks come late", () => {
    const moved = steps(play(createEarthClock(), 5, 20));
    expect(Math.min(...moved)).toBeGreaterThan(0.12);
    expect(Math.max(...moved)).toBeLessThan(0.22);
  });

  it("stands still while paused, where it stopped", () => {
    const clock = createEarthClock();
    const stopped = play(clock, 1.05).at(-1)!;
    expect(clock.at(110, 0, 0, 2000)).toBe(stopped);
    expect(clock.at(110, 0, 0, 9000)).toBe(stopped);
  });

  it.each([10, 200])("never goes back when the game can't keep up with %i×", (speed) => {
    const clock = createEarthClock();
    const shown: number[] = [];
    // It runs at a third of the speed asked for.
    for (let now = 0; now < 5000; now += 20) shown.push(clock.at(Math.floor((now / 300) * speed), 1, speed, now));
    expect(Math.min(...steps(shown))).toBeGreaterThanOrEqual(0);
  });

  it("goes straight to a game's moment when that's far off, backwards too", () => {
    const clock = createEarthClock();
    play(clock, 1);
    expect(clock.at(5000, 0, 1, 1100)).toBe(5000);
    expect(clock.at(40, 0, 0, 1200)).toBe(40);
  });
});
