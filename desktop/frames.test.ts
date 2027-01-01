import { expect, it } from "vitest";
import { summary } from "./frames";

it("says how many frames a second, and which were late", () => {
  expect(summary([10, 10, 10, 10, 10, 10, 10, 10, 10, 30])).toBe("83.3 frames a second; usually 10.0 ms, slowest 5% over 30.0 ms, longest 30.0 ms; 1 of 10 late");
  expect(summary([])).toBe("no frames drawn");
});
