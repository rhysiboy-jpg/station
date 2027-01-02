import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCampaign, createStation, type Station } from "../sim";
import { keepAchievements } from "./achievements";

const inChapter = (chapter: number): Station => {
  const s = createCampaign(1);
  return { ...s, campaign: { ...(s.campaign as NonNullable<Station["campaign"]>), chapter } };
};

describe("keeping achievements (#418)", () => {
  let kept: Record<string, string>;
  let told: string[][];
  const withSteam = () => vi.stubGlobal("desktop", { achieved: (ids: string[]) => void told.push(ids) });
  beforeEach(() => {
    kept = {};
    told = [];
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("tells Steam of each once, as it's earned, and of them all at the next start", () => {
    withSteam();
    const achieve = keepAchievements();
    achieve(createStation());
    expect(told).toEqual([]);
    achieve(inChapter(2));
    achieve(inChapter(2));
    achieve(inChapter(3));
    expect(told).toEqual([["PAYING_ITS_WAY"], ["PEER_REVIEWED"]]);
    keepAchievements();
    expect(told.at(-1)).toEqual(["PAYING_ITS_WAY", "PEER_REVIEWED"]);
  });

  it("keeps those earned without Steam, and gives them once it's there", () => {
    keepAchievements()(inChapter(2));
    withSteam();
    keepAchievements();
    expect(told).toEqual([["PAYING_ITS_WAY"]]);
  });

  it("gives what personal bests from before say was earned", () => {
    kept["orbitwright.bests"] = JSON.stringify({ "night-shift": 720 });
    kept["orbitwright.campaignBests"] = JSON.stringify({ "GEO:hard": 300 });
    withSteam();
    keepAchievements();
    expect(told[0]).toHaveLength(10);
    expect(told[0]).toEqual(expect.arrayContaining(["SELF_SUFFICIENT", "NO_GOING_BACK", "ALWAYS_IN_SUNLIGHT", "NIGHT_SHIFT", "LESS_IS_MORE"]));
  });

  it("goes on when what was kept can't be read", () => {
    kept["orbitwright.achievements"] = "{";
    withSteam();
    keepAchievements()(inChapter(2));
    expect(told).toEqual([["PAYING_ITS_WAY"]]);
  });
});
