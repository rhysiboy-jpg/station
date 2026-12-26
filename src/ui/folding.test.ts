import { describe, expect, it } from "vitest";
import { createFold } from "./folding";

describe("a list with one row open at a time (#370)", () => {
  it("opens one and closes the last, and closes it when chosen again", () => {
    const fold = createFold();
    fold.toggle("a");
    expect(fold.open).toBe("a");
    fold.toggle("b");
    expect(fold.open).toBe("b");
    fold.toggle("b");
    expect(fold.open).toBeNull();
  });

  it("stays open while its row is there, and is forgotten when the row goes, even if it comes back", () => {
    const fold = createFold("a");
    fold.keep(["b", "a"]);
    expect(fold.open).toBe("a");
    fold.keep(["b"]);
    fold.keep(["a", "b"]);
    expect(fold.open).toBeNull();
  });
});
