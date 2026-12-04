import { describe, expect, it } from "vitest";
import {
  interestFade,
  advance,
  CAMPAIGN_ECONOMY,
  campaignOf,
  createCampaign,
  loadStation,
  PUBLIC_INTEREST_EVENTS,
  saveStation,
  TICKS_PER_ORBIT,
  type Station,
} from "./index";

const report = (station: Station) => {
  const c = campaignOf(station);
  if (!c) throw new Error("not a campaign");
  return c;
};
const { funding, operatingCost, publicInterest } = CAMPAIGN_ECONOMY;

describe("the economy", () => {
  it("pays funding and takes operating cost once per orbit, not before", () => {
    const start = createCampaign(1);
    const almost = advance(start, TICKS_PER_ORBIT - 1);
    const one = advance(almost, 1);
    const expected = report(start).fundingPerOrbit - report(start).operatingCostPerOrbit;

    expect(report(almost).money).toBe(report(start).money);
    expect(report(one).money).toBeCloseTo(report(start).money + expected, 6);
  });

  it("funds a base plus an amount per point of public interest", () => {
    const station = createCampaign(1);

    expect(report(station).fundingPerOrbit).toBeCloseTo(funding.base + funding.perPoint * publicInterest.start, 6);
    const keen = { ...station, campaign: { ...(station.campaign as NonNullable<Station["campaign"]>), publicInterest: 80 } };
    expect(report(keen).fundingPerOrbit).toBeGreaterThan(report(station).fundingPerOrbit);
  });

  it("costs an amount per crew member and per module to run", () => {
    // The starting station: 2 crew, 4 modules.
    expect(report(createCampaign(1)).operatingCostPerOrbit).toBeCloseTo(2 * operatingCost.perCrew + 4 * operatingCost.perModule, 6);
  });

  it("keeps a short ledger of recent orbits", () => {
    const station = advance(createCampaign(1), TICKS_PER_ORBIT * 8);
    const ledger = report(station).ledger;

    expect(ledger.length).toBe(CAMPAIGN_ECONOMY.ledgerOrbits);
    expect(ledger.at(-1)).toMatchObject({ orbit: 8, funding: expect.any(Number), operatingCost: expect.any(Number) });
  });

  it("lets money go below zero, which blocks spending but never ends the game", () => {
    const station = createCampaign(1);
    const broke = { ...station, campaign: { ...(station.campaign as NonNullable<Station["campaign"]>), money: -50 } };
    const later = advance(broke, TICKS_PER_ORBIT * 2);

    expect(report(broke).canSpend).toBe(false);
    expect(report(station).canSpend).toBe(true);
    expect(later.abandoned).toBe(false);
  });
});

describe("public interest", () => {
  it("starts near 30", () => {
    expect(report(createCampaign(1)).publicInterest).toBe(publicInterest.start);
    expect(publicInterest.start).toBeGreaterThanOrEqual(25);
    expect(publicInterest.start).toBeLessThanOrEqual(35);
  });

  it("fades a little each orbit on its own, never below zero", () => {
    const station = advance(createCampaign(1), TICKS_PER_ORBIT * 3);
    const bored = { ...station, campaign: { ...(station.campaign as NonNullable<Station["campaign"]>), publicInterest: 0.05 } };

    expect(report(station).publicInterest).toBeCloseTo(publicInterest.start - 3 * publicInterest.fade.base, 6);
    expect(report(advance(bored, TICKS_PER_ORBIT)).publicInterest).toBe(0);
  });

  it("fades faster the higher it is (#171): 0.2 an orbit up to 50, plus 0.05 for each point above", () => {
    expect(interestFade(30)).toBeCloseTo(0.2, 9);
    expect(interestFade(50)).toBeCloseTo(0.2, 9);
    expect(interestFade(70)).toBeCloseTo(1.2, 9);
    expect(interestFade(90)).toBeCloseTo(2.2, 9);
    const station = createCampaign(1);
    const high = { ...station, campaign: { ...(station.campaign as NonNullable<Station["campaign"]>), publicInterest: 90 } };
    expect(report(advance(high, TICKS_PER_ORBIT)).publicInterest).toBeCloseTo(90 - 2.2, 6);
  });

  it("drops when a module goes offline, with news saying why and by how much", () => {
    // Take the life support module's air away from... simply: mark it red long enough to fail.
    const station = createCampaign(1);
    const failing = { ...station, temperature: { 4: 80 }, redTicks: { 4: 10_000 } };
    const after = advance(failing, 1);

    expect(after.offline).toContain(4);
    const drop = PUBLIC_INTEREST_EVENTS["module-offline"].change;
    expect(report(after).publicInterest).toBeCloseTo(publicInterest.start + drop, 6);
    expect(report(after).news.at(-1)).toMatchObject({ change: drop, tick: after.tick });
    expect(report(after).news.at(-1)?.text).toMatch(/life support module/i);
  });

  it("drops further when crew have to be evacuated", () => {
    const station = createCampaign(1);
    // The habitat (3), where the crew are, fails.
    const failing = { ...station, temperature: { 3: 80 }, redTicks: { 3: 10_000 } };
    const after = advance(failing, 1);

    const expected = PUBLIC_INTEREST_EVENTS["module-offline"].change + PUBLIC_INTEREST_EVENTS["crew-evacuated"].change;
    expect(report(after).publicInterest).toBeCloseTo(publicInterest.start + expected, 6);
    expect(report(after).news.map((n) => n.change)).toEqual(
      expect.arrayContaining([PUBLIC_INTEREST_EVENTS["module-offline"].change, PUBLIC_INTEREST_EVENTS["crew-evacuated"].change]),
    );
  });

  it("is reported in the ledger with each orbit's fade", () => {
    const station = advance(createCampaign(1), TICKS_PER_ORBIT);

    expect(report(station).ledger.at(-1)?.publicInterestChange).toBeCloseTo(-publicInterest.fade.base, 6);
  });

  it("isn't part of the sandbox", () => {
    expect(campaignOf({ ...createCampaign(1), campaign: null })).toBeNull();
  });
});

describe("operating cost", () => {
  it("can be switched off with one setting", () => {
    expect(typeof operatingCost.enabled).toBe("boolean");
  });
});

describe("a campaign save", () => {
  it("keeps public interest, the ledger and the news", () => {
    const failing = { ...createCampaign(3), temperature: { 4: 80 }, redTicks: { 4: 10_000 } };
    const station = advance(failing, TICKS_PER_ORBIT * 2);
    const loaded = loadStation(saveStation(station));

    expect(loaded.ok && loaded.station).toEqual({ ...station, history: [] });
    expect(report(station).news.length).toBeGreaterThan(0);
  });
});
