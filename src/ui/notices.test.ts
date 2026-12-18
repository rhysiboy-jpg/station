// The news ticker's idea of a new story (#225).
import { describe, expect, it } from "vitest";
import { storyKey } from "./notices";

describe("the news ticker", () => {
  it("sees a second story in the same tick as new", () => {
    const one = [{ tick: 40, text: "The station flies east forward.", change: 0 }];
    const two = [...one, { tick: 40, text: "Ashby Telecom is watching.", change: 0 }];
    expect(storyKey(two)).not.toBe(storyKey(one));
    expect(storyKey([])).toBe("");
  });
});
