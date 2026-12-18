import { describe, expect, it } from "vitest";
import { CAMPAIGN_ECONOMY } from "../sim";
import { newsHistory, newsInterest } from "./economyPanel";

describe("the news shows a shrunk rise (#203)", () => {
  it("gives what it would have been", () => {
    expect(newsInterest({ change: 4.4, full: 8 })).toBe("+4 interest (+8, less at high interest)");
    expect(newsInterest({ change: 6 })).toBe("+6 interest");
    expect(newsInterest({ change: -5 })).toBe("−5 interest");
  });
});

describe("the news history (#227)", () => {
  it("shows every story kept, newest first, not just the last few", () => {
    const news = Array.from({ length: CAMPAIGN_ECONOMY.newsKept }, (_, i) => ({ tick: i, text: `Story ${i}`, change: 0 }));
    const items = newsHistory(news);
    expect(items).toHaveLength(CAMPAIGN_ECONOMY.newsKept);
    expect(items[0]).toContain(`Story ${CAMPAIGN_ECONOMY.newsKept - 1}`);
  });
});
