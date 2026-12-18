import { describe, expect, it } from "vitest";
import { modeEffect, modeLine } from "./modeText";

describe("a Control centre setting in words (#240)", () => {
  it("says what Boost and Economy do", () => {
    expect(modeEffect("boost")).toBe("Output +25%, power +25%, wear +25%.");
    expect(modeEffect("economy")).toBe("Output −25%, power −40%, wear −50%.");
  });

  it("says what a module runs at, and why it's Normal against its setting", () => {
    expect(modeLine({ set: "boost", running: "boost" })).toEqual({ text: "Running at Boost. Output +25%, power +25%, wear +25%." });
    expect(modeLine({ set: "economy", running: "normal", why: "the Control centre is offline" })).toEqual({ text: "Set to Economy, running at Normal: the Control centre is offline.", warn: true });
    expect(modeLine({ set: "normal", running: "normal", why: "it isn't on the Control centre's data network" })).toEqual({ text: "Can't be set: it isn't on the Control centre's data network.", warn: false });
  });
});
