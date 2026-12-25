import { describe, expect, it } from "vitest";
import { createCampaign, createStation, summaryOf, type StationSummary } from "../sim";
import type { EarlierPoint, SavedGame } from "./savedGames";
import { deleting, firstPoint, gameNote, goingBack } from "./startPoints";

const saved = (summary: StationSummary, more: Partial<SavedGame> = {}): SavedGame => ({ id: "a", playedAt: 1, ...summary, orbit: 44, ...more });
const named = (seed: number, difficulty: "standard" | "hard" = "standard"): StationSummary => {
  const summary = summaryOf(createCampaign(seed, difficulty));
  return { ...summary, mission: { ...summary.mission, name: "Quiet Harbour" } };
};
const running = saved(named(1));
const points: EarlierPoint[] = [{ kind: "chapter", number: 1 }, { kind: "orbit", number: 43 }];

describe("where a saved game starts from (#357)", () => {
  it("starts from its latest save, or its last Earlier point if that can't be read", () => {
    expect(firstPoint(running, points)).toBe("latest");
    expect(firstPoint(saved(named(1), { unreadable: true }), points)).toEqual({ kind: "orbit", number: 43 });
    expect(firstPoint(saved(named(1), { unreadable: true }), [])).toBeNull();
  });

  it("says first what there is to know: only what's true of this game", () => {
    expect(gameNote(running, points)).toBe("");
    expect(gameNote(saved(summaryOf(createStation())), [])).toBe("");
    expect(gameNote(saved(named(1), { abandoned: true }), points)).toBe("The crew left on orbit 44. You can look at what went wrong, or go back to an Earlier point.");
    // Abandoned on Hard, that's all there is.
    expect(gameNote(saved(named(1, "hard"), { abandoned: true }), [])).toBe("The crew left on orbit 44. You can look at what went wrong.");
    expect(gameNote(saved(named(1, "hard")), [])).toBe("One save, overwritten as you play: there's nothing earlier to go back to. Export opens once the campaign is complete.");
    expect(gameNote(saved({ ...named(1, "hard"), campaign: { chapter: 6, complete: true } }), [])).toBe("One save, overwritten as you play: there's nothing earlier to go back to.");
    expect(gameNote(saved(named(1), { unreadable: true }), points)).toContain("can still start from an Earlier point");
    expect(gameNote(saved(named(1), { unreadable: true }), [])).toContain("kept in case a later version can");
  });

  it("asks before an Earlier point replaces the latest save, and only when there's something to lose", () => {
    expect(goingBack(running, points[0]!)).toEqual({
      title: "Go back to the start of chapter 1?",
      text: "Quiet Harbour plays on from there, and its latest save, on orbit 44, is replaced.",
      yes: "Go back",
      no: "Cancel",
    });
    expect(goingBack(running, points[1]!)?.title).toBe("Go back to orbit 43?");
    expect(goingBack(saved(named(1), { abandoned: true }), points[0]!)).toBeNull();
    expect(goingBack(saved(named(1), { unreadable: true }), points[0]!)).toBeNull();
  });

  it("asks before deleting, and says how to keep a copy where that can be done", () => {
    expect(deleting(running, points)).toMatchObject({ title: "Delete Quiet Harbour?", text: "This can't be undone. Its Earlier points go too. To keep a copy, export it first.", yes: "Delete", no: "Keep it" });
    expect(deleting(saved(named(1, "hard")), []).text).toBe("This can't be undone.");
    expect(deleting(saved(named(1), { unreadable: true }), points).text).toBe("This can't be undone. Its Earlier points go too.");
  });
});
