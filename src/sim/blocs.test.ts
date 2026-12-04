// Blocs and rivalry (#173): from chapter 5 the National and Flagship sponsors
// belong to two rival blocs; working for one costs Standing with the other,
// and a Favoured bloc's launch vehicles are cheaper.
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  BLOC_IDS,
  BLOCS,
  blocFavoured,
  blocOf,
  CHAPTERS,
  campaignOf,
  contractById,
  createCampaign,
  LAUNCH_VEHICLES,
  launchWindowsAfter,
  loadStation,
  RIVALRY,
  saveStation,
  sponsorName,
  sponsorsFor,
  STORY_SPONSORS,
  vehiclePrice,
  advance,
  type BlocId,
  type Station,
} from "./index";
import { stepChapters } from "./chapters";
import { endContract } from "./contracts";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;

/** A campaign that has just opened chapter 5, with money to spend. */
function opened(seed = 1): Station {
  const c = createCampaign(seed);
  const s = stepChapters({ ...c, campaign: { ...campaign(c), chapter: 4, milestonesMet: CHAPTERS[3]?.milestones.map((_, i) => i) ?? [] } });
  return { ...s, campaign: { ...campaign(s), money: 500 } };
}

/** The named (non-company) sponsors of the cast, with their tiers. */
const named = (seed: number) => sponsorsFor(seed).filter((s) => s.kind !== "company").map((s) => ({ name: sponsorName(s), tier: s.tier }));

/** A sponsor of a bloc, and one of its rival's, from the named cast. */
function rivals(seed = 1): { ours: string; theirs: string; bloc: BlocId } {
  const c = campaign(opened(seed));
  const members = named(seed).filter((s) => s.tier !== "local" && !(s.name in STORY_SPONSORS));
  const ours = members.find((s) => blocOf(c, s.name) === "aster")?.name;
  const theirs = members.find((s) => blocOf(c, s.name) === "talon")?.name;
  if (!ours || !theirs) throw new Error("no sponsors in a bloc");
  return { ours, theirs, bloc: "aster" };
}

/** Meeting a contract for this sponsor. */
const meet = (station: Station, sponsor: string): Station => {
  const contract = { ...contractById("cool-flames"), sponsor };
  return { ...station, campaign: endContract(campaign(station), { contract, met: true, text: "Met.", money: 1, publicInterest: 0 }, station.tick) };
};

describe("the blocs", () => {
  it("split the National and Flagship sponsors by the seed when chapter 5 opens, half the Flagships each; Local sponsors stay neutral", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const before = campaign(createCampaign(seed));
      const c = campaign(opened(seed));
      // A cast name that's also a story sponsor's is that story sponsor.
      for (const s of named(seed).filter((x) => !(x.name in STORY_SPONSORS))) {
        expect(blocOf(before, s.name)).toBeNull();
        if (s.tier === "local") expect(blocOf(c, s.name)).toBeNull();
        else expect(BLOC_IDS).toContain(blocOf(c, s.name));
      }
      const flagships = [...named(seed).filter((s) => s.tier === "flagship").map((s) => s.name), ...Object.keys(STORY_SPONSORS).filter((n) => STORY_SPONSORS[n]?.tier === "flagship")];
      const aster = flagships.filter((n) => blocOf(c, n) === "aster").length;
      expect(Math.abs(aster - (flagships.length - aster))).toBeLessThanOrEqual(1);
      expect(blocOf(c, "Halden Biomedical")).toBeNull();
    }
    // The split is the seed's: the same every time, but not the same for every seed.
    const of = (seed: number) => named(seed).map((s) => blocOf(campaign(opened(seed)), s.name)).join();
    expect(of(3)).toBe(of(3));
    expect(new Set([1, 2, 3, 4, 5, 6].map((seed) => blocOf(campaign(opened(seed)), "Orrery Foundation"))).size).toBe(2);
  });

  it("cost the rival's sponsors half a Standing level for each contract met: the first strains, the second drops a level", () => {
    const { ours, theirs } = rivals();
    const station = { ...opened(), campaign: { ...campaign(opened()), standing: { [ours]: 0, [theirs]: 2 } } };
    const once = meet(station, ours);
    expect(campaign(once).standing[theirs]).toBe(2);
    expect(campaign(once).strained).toEqual([theirs]);
    expect(campaignOf(once)?.sponsors.find((s) => s.name === theirs)?.strained).toBe(true);
    const twice = meet(once, ours);
    expect(campaign(twice).standing[theirs]).toBe(1);
    expect(campaign(twice).strained).toEqual([]);
    expect(campaign(twice).news.at(-1)?.text).toMatch(/resents/);
    // Their own contract met clears a strain.
    const cleared = meet(once, theirs);
    expect(campaign(cleared).strained).toEqual([ours]);
    expect(RIVALRY.standingCost).toBe(0.5);
  });

  it("cost nothing for a neutral sponsor's contract, or before chapter 5", () => {
    const { theirs } = rivals();
    const station = { ...opened(), campaign: { ...campaign(opened()), standing: { [theirs]: 2 } } };
    expect(campaign(meet(station, "Halden Biomedical")).strained ?? []).toEqual([]);
    const early = createCampaign(1);
    const { ours } = rivals();
    expect(campaign(meet({ ...early, campaign: { ...campaign(early), standing: { [theirs]: 2 } } }, ours)).strained ?? []).toEqual([]);
  });

  it("take 20% off a Favoured bloc's own launch vehicles", () => {
    const { ours } = rivals();
    const station = opened();
    const favoured = { ...station, campaign: { ...campaign(station), standing: { [ours]: 2 } } };
    expect(blocFavoured(campaign(favoured), "aster")).toBe(true);
    const asters = (Object.keys(LAUNCH_VEHICLES) as (keyof typeof LAUNCH_VEHICLES)[]).filter((v) => LAUNCH_VEHICLES[v].maker === "aster");
    expect(asters.length).toBeGreaterThan(0);
    for (const v of asters) {
      expect(vehiclePrice(v, campaign(station))).toBe(LAUNCH_VEHICLES[v].price);
      expect(vehiclePrice(v, campaign(favoured))).toBeCloseTo(LAUNCH_VEHICLES[v].price * 0.8, 9);
    }
    expect(vehiclePrice("light-cargo", campaign(favoured))).toBe(LAUNCH_VEHICLES["light-cargo"].price);
    // Booking pays the discounted price.
    const v = asters[0] as keyof typeof LAUNCH_VEHICLES;
    const manifest = { equipment: {}, food: 10, water: 0 };
    const paid = (s: Station) => {
      const r = applyCommand(s, { type: "order-launch", vehicle: v, window: launchWindowsAfter(s.tick, 1)[0] as number, manifest });
      if (!r.ok) throw new Error(r.message);
      return campaign(s).money - campaign(r.station).money;
    };
    expect(paid(station) - paid(favoured)).toBeCloseTo(LAUNCH_VEHICLES[v].price * 0.2, 6);
  });

  it("meet chapter 5's milestone once a bloc is Favoured", () => {
    const station = opened();
    const index = CHAPTERS[4]?.milestones.findIndex((m) => m.kind === "blocFavoured") ?? -1;
    expect(index).toBeGreaterThanOrEqual(0);
    expect(campaign(advance(station, 1)).milestonesMet).not.toContain(index);
    const { ours } = rivals();
    const favoured = { ...station, campaign: { ...campaign(station), standing: { [ours]: 2 } } };
    expect(campaign(advance(favoured, 1)).milestonesMet).toContain(index);
  });

  it("are shown on a sponsor's report, and strains are saved", () => {
    const { ours, theirs } = rivals();
    const station = meet({ ...opened(), campaign: { ...campaign(opened()), standing: { [ours]: 0, [theirs]: 1 } } }, ours);
    expect(campaignOf(station)?.sponsors.find((s) => s.name === ours)?.bloc).toBe("aster");
    expect(campaignOf(station)?.blocs.of[theirs]).toBe("talon");
    const loaded = loadStation(saveStation(station));
    if (!loaded.ok) throw new Error("didn't load");
    expect(campaign(loaded.station).strained).toEqual([theirs]);
    expect(BLOCS.aster.rival).toBe("talon");
  });
});
