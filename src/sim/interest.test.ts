import { describe, expect, it } from "vitest";
import { moveInterest, riseShare } from "./interest";

describe("diminishing gains in public interest (#203)", () => {
  it("lands a rise in full up to 70, and shrinks it in a straight line to half at 100", () => {
    expect(riseShare(30)).toBe(1);
    expect(riseShare(70)).toBe(1);
    expect(riseShare(85)).toBeCloseTo(0.75);
    expect(riseShare(100)).toBeCloseTo(0.5);
  });

  it("shrinks a rise at high interest, and says what it would have been", () => {
    const r = moveInterest(85, 8);
    expect(r.moved).toBeCloseTo(6);
    expect(r.interest).toBeCloseTo(91);
    expect(r.full).toBe(8);
  });

  it("lands a rise below 70 in full, with nothing to explain", () => {
    expect(moveInterest(40, 6)).toEqual({ interest: 46, moved: 6 });
  });

  it("never shrinks a loss", () => {
    expect(moveInterest(90, -5)).toEqual({ interest: 85, moved: -5 });
  });

  it("keeps interest between 0 and 100", () => {
    expect(moveInterest(99, 20).interest).toBeLessThanOrEqual(100);
    expect(moveInterest(3, -10).interest).toBe(0);
  });
});
