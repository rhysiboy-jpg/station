import { describe, expect, it } from "vitest";
import { shortOfSpace } from "./statusRoom";

describe("room for a module's details under the status panel (#369)", () => {
  it("runs short under 300 px, more at a larger text size", () => {
    expect(shortOfSpace(868, 540, 1)).toBe(false);
    expect(shortOfSpace(768, 540, 1)).toBe(true);
    expect(shortOfSpace(868, 540, 1.3)).toBe(true);
  });
});
