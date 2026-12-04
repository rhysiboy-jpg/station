import { describe, expect, it } from "vitest";
import { newsInterest } from "./economyPanel";

describe("the news shows a shrunk rise (#203)", () => {
  it("gives what it would have been", () => {
    expect(newsInterest({ change: 4.4, full: 8 })).toBe("+4 interest (+8, less at high interest)");
    expect(newsInterest({ change: 6 })).toBe("+6 interest");
    expect(newsInterest({ change: -5 })).toBe("−5 interest");
  });
});
