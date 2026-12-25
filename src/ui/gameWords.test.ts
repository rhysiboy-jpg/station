import { describe, expect, it } from "vitest";
import { createCampaign, createStation, summaryOf } from "../sim";
import { gameWords, playedWords, pointWords } from "./gameWords";

describe("a saved game in words (#355)", () => {
  it("says what it is and how far it has got", () => {
    const campaign = summaryOf(createCampaign(1));
    expect(gameWords(campaign)).toBe("Campaign · Standard · Chapter 1 · Orbit 1");
    expect(gameWords({ ...campaign, campaign: { chapter: 6, complete: true }, orbit: 321, difficulty: "easy" })).toBe("Campaign · Easy · Free play · Orbit 321");
    expect(gameWords({ ...campaign, orbitType: "GEO" })).toBe("Campaign · Standard · Geostationary orbit · Chapter 1 · Orbit 1");
    expect(gameWords(summaryOf({ ...createStation(), difficulty: "hard" }))).toBe("Sandbox · Hard · Orbit 1");
  });

  it("says if it keeps one save, was abandoned or can't be read", () => {
    const hard = summaryOf(createCampaign(1, "hard"));
    expect(gameWords(hard)).toBe("Campaign · Hard · Chapter 1 · Orbit 1 · One save");
    expect(gameWords({ ...summaryOf(createCampaign(1)), abandoned: true })).toBe("Campaign · Standard · Chapter 1 · Orbit 1 · Abandoned");
    expect(gameWords({ ...summaryOf(createStation()), unreadable: true })).toBe("Sandbox · Standard · Orbit 1 · Can't be read");
  });

  it("says when it was last played", () => {
    const now = Date.UTC(2026, 11, 25, 12);
    const ago = (minutes: number) => playedWords(now - minutes * 60_000, now);
    expect([ago(0), ago(1), ago(59), ago(60), ago(23 * 60), ago(24 * 60), ago(6 * 24 * 60)]).toEqual(["Just now", "1 minute ago", "59 minutes ago", "1 hour ago", "23 hours ago", "1 day ago", "6 days ago"]);
    expect(ago(30 * 24 * 60)).toBe("25 November 2026");
    // A clock put back since, and a time that isn't known.
    expect(ago(-5)).toBe("Just now");
    expect(playedWords(0, now)).toBe("");
  });

  it("names an Earlier point", () => {
    expect(pointWords({ kind: "chapter", number: 3 })).toBe("Start of chapter 3");
    expect(pointWords({ kind: "orbit", number: 44 })).toBe("Back to orbit 44");
  });
});
