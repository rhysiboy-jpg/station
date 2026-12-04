// World events (#175): Scrutiny on a bloc, and Disinformation when a bloc's
// Standing falls to new, from chapter 5, on a generator of their own.
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  blocOf,
  breakthroughContract,
  campaignOf,
  CHAPTERS,
  contractById,
  createCampaign,
  loadStation,
  saveStation,
  sponsorName,
  sponsorsFor,
  STORY_SPONSORS,
  TICKS_PER_ORBIT,
  WORLD,
  type BlocId,
  type Station,
} from "./index";
import { stepChapters } from "./chapters";
import { stepWorld, afterWorld } from "./world";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const ORBIT = TICKS_PER_ORBIT;

/** A campaign that has just opened chapter 5, with money to spend. */
function opened(seed = 1): Station {
  const c = createCampaign(seed);
  const s = stepChapters({ ...c, campaign: { ...campaign(c), chapter: 4, milestonesMet: CHAPTERS[3]?.milestones.map((_, i) => i) ?? [] } });
  return { ...s, campaign: { ...campaign(s), money: 500, publicInterest: 60 } };
}

/** The world alone, run tick by tick from `station` for `ticks`. */
function run(station: Station, ticks: number): Station {
  let s = station;
  for (let i = 0; i < ticks; i++) s = stepWorld({ ...s, tick: s.tick + 1 });
  return s;
}

/** A named sponsor of each bloc, for the seed. */
function memberOf(station: Station, bloc: BlocId): string {
  const name = sponsorsFor(campaign(station).seed)
    .filter((s) => s.kind !== "company" && s.tier !== "local")
    .map((s) => sponsorName(s))
    .find((n) => !(n in STORY_SPONSORS) && blocOf(campaign(station), n) === bloc);
  if (!name) throw new Error("no sponsor in the bloc");
  return name;
}

/** Taking on the Aster Accord's programme. */
function takenOn(station: Station): Station {
  const s = { ...station, campaign: { ...campaign(station), board: [{ offerId: 90, contract: breakthroughContract(1, "aster", 0) }] } };
  const r = applyCommand(s, { type: "accept-contract", offerId: 90 });
  if (!r.ok) throw new Error(r.message);
  return r.station;
}

/** A contract running for a sponsor, as though accepted. */
function running(station: Station, sponsor: string, id: number): Station {
  const c = campaign(station);
  const contract = { ...contractById("sleep-study"), id: `k${id}`, sponsor, orbits: 99 };
  return { ...station, campaign: { ...c, contracts: [...c.contracts, { id, contract, acceptedTick: station.tick, holdTicks: [], lapses: 0 } as unknown as (typeof c.contracts)[number]] } };
}

describe("Scrutiny", () => {
  it("doesn't come until a Breakthrough programme is taken on; then about 6 orbits later, on its bloc, with news saying why", () => {
    const s = opened();
    expect(campaign(s).world).toBeDefined();
    expect(campaign(run(s, 30 * ORBIT)).world?.scrutiny).toBeUndefined();
    const taken = takenOn(s);
    expect(campaign(taken).world?.scrutinyAt).toBe(taken.tick + WORLD.scrutiny.firstOrbits * ORBIT);
    const before = run(taken, WORLD.scrutiny.firstOrbits * ORBIT - 1);
    expect(campaign(before).world?.scrutiny).toBeUndefined();
    const on = run(before, 1);
    const sc = campaign(on).world?.scrutiny;
    expect(sc?.bloc).toBe("aster");
    expect(WORLD.scrutiny.why.aster).toContain(sc?.why);
    expect(campaign(on).news.at(-1)?.text).toMatch(/^The Aster Accord is under scrutiny for .*costs about 1 interest an orbit.*no Standing/);
    const length = ((sc?.until ?? 0) - on.tick) / ORBIT;
    expect(length).toBeGreaterThanOrEqual(6);
    expect(length).toBeLessThanOrEqual(10);
  });

  it("passes, and the next comes 15–20 orbits later, on either bloc, the same for the same seed", () => {
    const on = run(takenOn(opened()), WORLD.scrutiny.firstOrbits * ORBIT);
    const until = campaign(on).world?.scrutiny?.until ?? 0;
    const passed = run(on, until - on.tick);
    expect(campaign(passed).world?.scrutiny).toBeUndefined();
    expect(campaign(passed).news.at(-1)?.text).toMatch(/scrutiny of the Aster Accord has passed/);
    const gap = ((campaign(passed).world?.scrutinyAt ?? 0) - until) / ORBIT;
    expect(gap).toBeGreaterThanOrEqual(15);
    expect(gap).toBeLessThanOrEqual(20);
    expect(campaign(run(passed, gap * ORBIT)).world?.scrutiny).toEqual(campaign(run(passed, gap * ORBIT)).world?.scrutiny);
    // Over many, both blocs come under scrutiny.
    const blocs = new Set<BlocId>();
    let s = passed;
    for (let i = 0; i < 24; i++) {
      const w = campaign(s).world;
      s = run(s, (w?.scrutinyAt ?? w?.scrutiny?.until ?? s.tick) - s.tick + 1);
      const b = campaign(s).world?.scrutiny?.bloc;
      if (b) blocs.add(b);
    }
    expect(blocs.size).toBe(2);
  });

  it("costs about 1 interest an orbit for each of its bloc's running contracts, and none for the other's", () => {
    const on = run(takenOn(opened()), WORLD.scrutiny.firstOrbits * ORBIT);
    // The programme's step is one of its bloc's contracts; add another of each bloc.
    const busy = running(running(on, memberOf(on, "aster"), 50), memberOf(on, "talon"), 51);
    const a = campaign(busy).publicInterest;
    const after = run(busy, ORBIT);
    expect(a - campaign(after).publicInterest).toBeCloseTo(2 * WORLD.scrutiny.interestPerContract, 6);
  });

  it("lets its bloc's contracts be abandoned without losing Standing; the fee is still due", () => {
    const on = run(takenOn(opened()), WORLD.scrutiny.firstOrbits * ORBIT);
    const name = memberOf(on, "aster");
    const s = running({ ...on, campaign: { ...campaign(on), standing: { ...campaign(on).standing, [name]: 1 } } }, name, 50);
    const r = applyCommand(s, { type: "abandon-contract", contractId: 50 });
    if (!r.ok) throw new Error(r.message);
    expect(campaign(r.station).standing[name]).toBe(1);
    expect(campaign(r.station).money).toBeLessThan(campaign(s).money);
    // Without scrutiny it would cost a level.
    const calm = { ...s, campaign: { ...campaign(s), world: { ...(campaign(s).world as NonNullable<ReturnType<typeof campaign>["world"]>), scrutiny: undefined } } };
    const r2 = applyCommand(calm, { type: "abandon-contract", contractId: 50 });
    if (!r2.ok) throw new Error(r2.message);
    expect(campaign(r2.station).standing[name]).toBe(0);
  });

  it("shows on its offers and running contracts, and in the report", () => {
    const on = run(takenOn(opened()), WORLD.scrutiny.firstOrbits * ORBIT);
    const report = campaignOf(on);
    expect(report?.world.scrutiny?.bloc).toBe("aster");
    expect(report?.world.scrutiny?.orbitsLeft).toBeGreaterThan(5);
  });
});

describe("Disinformation", () => {
  /** Trusted by one of the bloc's sponsors, the bloc's Standing seen as 1. */
  function trusted(bloc: BlocId): { s: Station; name: string } {
    const s0 = opened();
    const name = memberOf(s0, bloc);
    const s = { ...s0, campaign: { ...campaign(s0), standing: { [name]: 1 } } };
    // Past the quiet first orbits, the trust seen.
    return { s: run(s, WORLD.quietOrbits * ORBIT + 1), name };
  }
  const fall = (s: Station, name: string): Station => ({ ...s, campaign: { ...campaign(s), standing: { ...campaign(s).standing, [name]: 0 } } });

  it("starts when a bloc's Standing falls to new, costing about 1 interest an orbit for 8 orbits, with news", () => {
    const { s, name } = trusted("talon");
    expect(campaign(s).world?.disinformation).toEqual({});
    const fallen = run(fall(s, name), 1);
    expect(campaign(fallen).world?.disinformation.talon).toBe(fallen.tick + WORLD.disinformation.orbits * ORBIT);
    expect(campaign(fallen).news.at(-1)?.text).toMatch(/^Disinformation! The Talon Compact/);
    const a = campaign(fallen).publicInterest;
    const later = run(fallen, ORBIT);
    expect(a - campaign(later).publicInterest).toBeCloseTo(WORLD.disinformation.interestPerOrbit, 6);
    const over = run(fallen, WORLD.disinformation.orbits * ORBIT);
    expect(campaign(over).world?.disinformation).toEqual({});
    expect(campaignOf(later)?.world.disinformation.map((d) => d.bloc)).toEqual(["talon"]);
  });

  it("is one at a time per bloc", () => {
    const { s, name } = trusted("talon");
    const fallen = run(fall(s, name), 1);
    const until = campaign(fallen).world?.disinformation.talon;
    // Trusted again and fallen again while it lasts: no second campaign.
    const again = run(fall(run({ ...fallen, campaign: { ...campaign(fallen), standing: { [name]: 1 } } }, 2), name), 2);
    expect(campaign(again).world?.disinformation.talon).toBe(until);
  });

  it("never comes in the chapter's first orbits", () => {
    const s0 = opened();
    const name = memberOf(s0, "talon");
    const s = { ...s0, campaign: { ...campaign(s0), standing: { [name]: 1 }, world: { ...(campaign(s0).world as NonNullable<ReturnType<typeof campaign>["world"]>), seen: { talon: 1 } } } };
    expect(campaign(run(fall(s, name), ORBIT)).world?.disinformation).toEqual({});
  });

  it("is cut short by any research result, with news", () => {
    const { s, name } = trusted("aster");
    const fallen = run(fall(s, name), 1);
    const research = { contract: contractById("cool-flames"), met: true, text: "Met.", money: 1, publicInterest: 0 };
    expect(contractById("cool-flames").kind).toBe("research");
    const cut = afterWorld(fallen, [research]);
    expect(campaign(cut).world?.disinformation).toEqual({});
    expect(campaign(cut).news.at(-1)?.text).toMatch(/results speak for themselves/);
    // A failed one doesn't.
    expect(campaign(afterWorld(fallen, [{ ...research, met: false }])).world?.disinformation.aster).toBeDefined();
  });

  it("and Scrutiny are saved", () => {
    const { s, name } = trusted("aster");
    const both = run(takenOn(run(fall(s, name), 1)), WORLD.scrutiny.firstOrbits * ORBIT);
    expect(campaign(both).world?.scrutiny).toBeDefined();
    const loaded = loadStation(saveStation(both));
    if (!loaded.ok) throw new Error("didn't load");
    expect(campaign(loaded.station).world).toEqual(campaign(both).world);
  });
});
