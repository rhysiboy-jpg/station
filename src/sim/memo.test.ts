import { describe, expect, it } from "vitest";
import { blocCachesSize, blocOf, blocSplit } from "./blocs";
import { rememberedBySeed } from "./memo";

describe("remembering per seed (#228)", () => {
  it("keeps only the most recent seeds", () => {
    let worked = 0;
    const square = rememberedBySeed((seed) => (worked++, seed * seed), 3);
    for (const seed of [1, 2, 3, 4, 5]) square(seed);
    expect(square.size()).toBe(3);
    expect(square(5)).toBe(25);
    expect(worked).toBe(5);
    square(1);
    expect(worked).toBe(6);
  });

  it("bounds the blocs' caches, however many campaigns are started", () => {
    for (let seed = 1; seed <= 100; seed++) {
      blocSplit(seed);
      blocOf({ seed, chapter: 5 }, "Nobody in particular");
    }
    expect(blocCachesSize()).toBeLessThanOrEqual(16);
  });
});

describe("hot queries are worked out once per station (#228)", async () => {
  const { advance, CHAPTERS, createCampaign, facesOf, reserveOf } = await import("./index");
  const { jobAssignments } = await import("./jobs");
  const s = createCampaign(1);

  it("job assignments", () => {
    expect(jobAssignments(s)).toBe(jobAssignments(s));
  });

  it("an attitude's faces, per attitude", () => {
    expect(facesOf(s, "east")).toBe(facesOf(s, "east"));
    expect(facesOf(s, "north")).not.toBe(facesOf(s, "east"));
  });

  it("the Reserve", () => {
    // Chapter 4 opened as the campaign opens it, so Wear runs and there's a Reserve.
    const c = s.campaign as NonNullable<typeof s.campaign>;
    const worn = advance({ ...s, campaign: { ...c, chapter: 3, milestonesMet: (CHAPTERS[2]?.milestones ?? []).map((_, i) => i) } }, 1);
    expect(reserveOf(worn)).not.toBeNull();
    expect(reserveOf(worn)).toBe(reserveOf(worn));
  });
});
