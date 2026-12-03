// The campaign's tick as ordered stages (#97): each stage takes the station
// and returns it with its campaign updated, so one can be run on its own.
import { describe, expect, it } from "vitest";
import { CAMPAIGN_STAGES, createCampaign, LAUNCH_TRANSIT_ORBITS, powerOf, TICKS_PER_ORBIT, type Station } from "./index";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
/** A tick's context where nothing happened to the station's own systems. */
const at = (station: Station) => ({ before: station, after: station, power: powerOf(station) });

describe("campaign stages, one at a time", () => {
  it("a launch whose transit is over joins the dock queue, with news, and counts as arrived", () => {
    const base = createCampaign(1);
    const window = 2 * TICKS_PER_ORBIT;
    const s: Station = {
      ...base,
      tick: window + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT,
      campaign: { ...campaign(base), launches: [{ id: 1, vehicle: "light-cargo", window, manifest: { food: 50, water: 0, equipment: { antenna: 1 } }, paid: 40 }] },
    };
    const out = campaign(CAMPAIGN_STAGES.arrivals(s, at(s)));
    expect(out.launches).toEqual([]);
    expect(out.arrivals).toEqual([{ id: campaign(s).nextArrivalId, module: "cargo-ship", cargo: { food: 50, water: 0, equipment: { antenna: 1 } } }]);
    expect(out.record.launchesArrived).toBe(campaign(s).record.launchesArrived + 1);
    expect(out.news.at(-1)?.text).toMatch(/cargo ship has arrived/);
  });

  it("an orbit's end pays funding less running costs, fades interest, and writes the ledger; mid-orbit it does nothing", () => {
    const base = createCampaign(1);
    const s: Station = { ...base, tick: 3 * TICKS_PER_ORBIT };
    const out = campaign(CAMPAIGN_STAGES.orbitEnd(s, at(s)));
    const entry = out.ledger.at(-1);
    expect(entry?.orbit).toBe(3);
    expect(out.money).toBeCloseTo(campaign(s).money + (entry?.funding ?? 0) - (entry?.operatingCost ?? 0));
    expect(out.publicInterest).toBeLessThan(campaign(s).publicInterest);
    const mid = { ...s, tick: s.tick + 1 };
    expect(CAMPAIGN_STAGES.orbitEnd(mid, at(mid))).toBe(mid);
  });

  it("crew eat from the hold", () => {
    const s = createCampaign(1);
    const out = campaign(CAMPAIGN_STAGES.supplies(s, at(s)));
    expect(out.cargo.food).toBeLessThan(campaign(s).cargo.food);
  });

  it("the board gains one offer at an orbit's end, and is left alone between", () => {
    const base = createCampaign(1);
    const fresh = { ...base, tick: 4 * TICKS_PER_ORBIT, campaign: { ...campaign(base), board: [] } };
    expect(campaign(CAMPAIGN_STAGES.board(fresh, at(fresh))).board.filter((o) => !o.teaser)).toHaveLength(1);
    const between = { ...fresh, tick: fresh.tick + 1 };
    expect(CAMPAIGN_STAGES.board(between, at(between))).toBe(between);
  });
});
