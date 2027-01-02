import { describe, expect, it } from "vitest";
import { fitted, readLeft } from "./window";

const left = { x: 0, y: 0, width: 1920, height: 1040 };
const right = { x: 1920, y: 0, width: 2560, height: 1400 };

describe("where the window opens", () => {
  it("is where it was left, on either screen", () => {
    for (const at of [{ x: 100, y: 50, width: 1600, height: 900 }, { x: 2200, y: 100, width: 1600, height: 900 }]) expect(fitted(at, [left, right])).toEqual(at);
  });
  it("is nowhere, when the screen it was on is gone", () => {
    expect(fitted({ x: 2200, y: 100, width: 1600, height: 900 }, [left])).toBeNull();
    expect(fitted({ x: 1900, y: 0, width: 1600, height: 900 }, [left])).toBeNull();
  });
  it("is brought wholly onto its screen, and made to fit a smaller one", () => {
    expect(fitted({ x: 1000, y: -30, width: 1600, height: 900 }, [left])).toEqual({ x: 320, y: 0, width: 1600, height: 900 });
    expect(fitted({ x: 1900, y: 100, width: 2400, height: 1300 }, [left, right])).toEqual({ x: 1920, y: 100, width: 2400, height: 1300 });
    expect(fitted({ x: 50, y: 50, width: 3000, height: 2000 }, [left])).toEqual(left);
    expect(fitted({ x: 50, y: 50, width: 300, height: 200 }, [left])).toEqual({ x: 50, y: 50, width: 1024, height: 600 });
  });
  it("isn't taken from anything that isn't a place", () => {
    for (const text of [undefined, "", "{", "null", "[]", '{"x":1,"y":2,"width":"3","height":4}']) expect(readLeft(text)).toBeNull();
    expect(readLeft('{"x":1,"y":2,"width":3,"height":4,"maximized":true}')).toEqual({ x: 1, y: 2, width: 3, height: 4, maximized: true });
  });
});
