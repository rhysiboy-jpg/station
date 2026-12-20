// Earth's weather behind the station (#285): the prevailing winds.
import { describe, expect, it } from "vitest";
import { windAt } from "./weather";

describe("the weather behind the station (#285)", () => {
  it("the trade winds blow west in the tropics and the westerlies east at mid-latitudes, faster", () => {
    expect(windAt(0)).toBeLessThan(0);
    expect(windAt(10)).toBeLessThan(0);
    expect(windAt(-10)).toBeLessThan(0);
    expect(windAt(45)).toBeGreaterThan(0);
    expect(windAt(-50)).toBeGreaterThan(0);
    expect(windAt(48)).toBeGreaterThan(-windAt(0));
  });
});
