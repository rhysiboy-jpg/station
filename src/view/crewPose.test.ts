// How people hold themselves, and which side of them is seen (#395).
import { describe, expect, it } from "vitest";
import { asleep, blend, climbing, exercising, floating, gliding, LONG, pushingOff, RESTS, seen, talking, working, workingOutside, type Joint, type Pose } from "./crewPose";

const all: [string, Pose][] = [
  ...Array.from({ length: RESTS }, (_, way): [string, Pose] => [`resting ${way}`, floating(way, 3, 1)]),
  ["talking", talking(3, 1, 1)], ["working", working(3, 1)], ["working outside", workingOutside(3, 1, -1)], ["gliding", gliding(3, 1)],
  ["asleep", asleep(3, 1)], ["exercising", exercising(3, 1, 1)], ["climbing", climbing(5)], ["pushing off", pushingOff],
  ["between two", blend(floating(1, 3, 1), gliding(3, 1), 0.5)],
];
const apart = (a: Joint, b: Joint) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe("a pose, as it's seen", () => {
  it("keeps every arm and leg its own length, whichever side is seen", () => {
    for (const [name, pose] of all)
      for (const roll of [0, 1, 2.5, 4]) {
        const { arms, legs } = seen({ ...pose, roll });
        for (const [a, b, c] of arms) expect([apart(a!, b!), apart(b!, c!)].map((n) => n.toFixed(6)), name).toEqual([LONG.upper, LONG.fore].map((n) => n.toFixed(6)));
        for (const [a, b, c, d] of legs) expect([apart(a!, b!), apart(b!, c!), apart(c!, d!)].map((n) => n.toFixed(6)), name).toEqual([LONG.thigh, LONG.shin, LONG.foot].map((n) => n.toFixed(6)));
      }
  });

  it("draws every piece once, and what's nearer over what's further", () => {
    for (const [name, pose] of all) {
      const { order } = seen(pose);
      expect(order, name).toHaveLength(13);
      expect(new Set(order).size, name).toBe(13);
    }
    // Curled up, their forearms and knees are in front of them: over their chest from the front, and under it from the back.
    const curled = floating(1, 0, -Math.PI / 2);
    const front = seen({ ...curled, roll: 0 }).order;
    const back = seen({ ...curled, roll: Math.PI }).order;
    for (const part of ["fore0", "fore1", "thigh0", "thigh1"] as const) {
      expect(front.indexOf(part)).toBeGreaterThan(front.indexOf("chest"));
      expect(back.indexOf(part)).toBeLessThan(back.indexOf("chest"));
    }
    expect(front.indexOf("pack")).toBe(0);
    expect(back.indexOf("pack")).toBeGreaterThan(back.indexOf("chest"));
  });

  it("is their back at work and gliding, their side on the kit and talking, and their chest in a bag", () => {
    for (let t = 0; t < 40; t += 0.7) {
      for (const pose of [working(t, 1), gliding(t, 1)]) expect(Math.cos(pose.roll)).toBeLessThan(-0.85);
      for (const side of [1, -1] as const) for (const pose of [exercising(t, 1, side), talking(t, 1, side)]) expect(Math.sin(pose.roll) * side).toBeGreaterThan(0.9);
      expect(Math.cos(asleep(t, 1).roll)).toBeGreaterThan(0.95);
    }
  });

  it("reaches no further than an arm's length past their head, so nobody needs more room than before", () => {
    for (const [name, pose] of all)
      for (let roll = 0; roll < 6.3; roll += 0.3) {
        const { arms, legs } = seen({ ...pose, roll });
        for (const [x, y] of [...arms, ...legs].flat()) {
          expect(Math.abs(x), name).toBeLessThan(36);
          expect(Math.abs(y), name).toBeLessThan(59);
        }
      }
  });

  it("rolls the short way round between two sides", () => {
    const [a, b] = [{ ...gliding(0, 0), roll: 3 }, { ...gliding(0, 0), roll: -3 }];
    expect(Math.cos(blend(a, b, 0.5).roll)).toBeLessThan(-0.99);
  });
});
