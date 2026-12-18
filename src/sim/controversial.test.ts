// Controversial contracts and a mixed board (#150): defence and surveillance
// work from chapter 3, offered more often the higher public interest is,
// paying 2 to 3 times the money and costing public interest and Flagship
// standing on accepting; and a board that prefers kinds it isn't showing.
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  campaignOf,
  capabilityOf,
  CONTRACT_TEMPLATES,
  CONTROVERSIAL,
  controversialShare,
  createCampaign,
  fillBoard,
  generateContract,
  sponsorByName,
  sponsorsFor,
  type CommandResult,
  type Contract,
  type Station,
} from "./index";
import { randomStream } from "./random";
import { contractCards, sponsorsPage } from "../ui/contractCards";

const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}: ${result.message}`);
  return result.station;
};
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;

/** A fresh board's generated offers, on many draws, in a chapter at a public interest. */
function offered(chapter: number, publicInterest: number, boards = 400): Contract[] {
  const base = createCampaign(1);
  return Array.from({ length: boards }, (_, seed) => {
    const s = { ...base, campaign: { ...campaign(base), chapter, publicInterest, board: [], random: seed + 1 } };
    return fillBoard(s, "fresh", chapter).board.filter((o) => o.contract.template && !o.teaser).map((o) => o.contract);
  }).flat();
}
const shareOf = (ks: Contract[]) => ks.filter((k) => k.controversial).length / ks.length;

describe("controversial contracts", () => {
  it("are never offered before chapter 3, nor below public interest 40", () => {
    expect(offered(2, 90).some((k) => k.controversial)).toBe(false);
    expect(offered(3, 39).some((k) => k.controversial)).toBe(false);
    expect(controversialShare(39)).toBe(0);
  });

  it("are offered more often the higher public interest is: about 1 in 10 at 40, 1 in 4 at 80", () => {
    expect(controversialShare(40)).toBeCloseTo(0.1, 6);
    expect(controversialShare(80)).toBeCloseTo(0.25, 6);
    expect(controversialShare(100)).toBeCloseTo(0.25, 6);
    const at40 = shareOf(offered(3, 40));
    const at80 = shareOf(offered(3, 80));
    expect(at40).toBeGreaterThan(0.04);
    expect(at40).toBeLessThan(0.16);
    expect(at80).toBeGreaterThan(0.17);
    expect(at80).toBeLessThan(0.33);
    expect(at80).toBeGreaterThan(at40);
  });

  it("come from their own National contractors, and speak plainly", () => {
    const cast = sponsorsFor(1);
    for (const k of offered(3, 80).filter((k) => k.controversial)) {
      expect(sponsorByName(cast, k.sponsor)?.tier).toBe("national");
      expect(cast.find((s) => s.kind === "contractor" && k.sponsor.startsWith(s.first))).toBeDefined();
      expect(k.controversial?.publicInterest).toBeGreaterThanOrEqual(CONTROVERSIAL.publicInterest[0]);
      expect(k.controversial?.publicInterest).toBeLessThanOrEqual(CONTROVERSIAL.publicInterest[1]);
      expect(k.rewardChoices).toBeUndefined();
    }
  });

  it("pay 2 to 3 times the money", () => {
    const cap = { ...capabilityOf(createCampaign(1)), publicInterest: 80 };
    for (const t of CONTRACT_TEMPLATES.filter((t) => t.controversial)) {
      for (let seed = 1; seed <= 20; seed++) {
        const k = generateContract(t, cap, sponsorsFor(1), randomStream(seed).draw, 1);
        const plain = generateContract({ ...t, controversial: undefined }, cap, sponsorsFor(1), randomStream(seed).draw, 1);
        // Work the station already meets keeps its $5M cap (#222).
        if (k.reward.money === 5 && plain.reward.money <= 5) continue;
        expect(k.reward.money).toBeGreaterThanOrEqual(plain.reward.money * CONTROVERSIAL.pay[0] - 0.5);
        expect(k.reward.money).toBeLessThanOrEqual(plain.reward.money * CONTROVERSIAL.pay[1] + 0.5);
      }
    }
  });

  /** A chapter 3 station at public interest 60, trusted by a Flagship and a Local sponsor, with a controversial offer. */
  function tempted(): { station: Station; contract: Contract; flagship: string } {
    const base = createCampaign(1);
    const cast = sponsorsFor(campaign(base).seed);
    const flagship = cast.find((s) => s.tier === "flagship" && s.kind === "agency");
    const local = cast.find((s) => s.tier === "local" && s.kind === "agency");
    if (!flagship || !local) throw new Error("no sponsors");
    const name = (s: typeof flagship) => `${s.first} ${s.last}`;
    const t = CONTRACT_TEMPLATES.find((t) => t.id === "targeting-sensor");
    if (!t) throw new Error("no targeting-sensor template");
    const contract = generateContract(t, { ...capabilityOf(base), publicInterest: 60 }, cast, randomStream(2).draw, 1);
    const station = {
      ...base,
      campaign: { ...campaign(base), chapter: 3, publicInterest: 60, standing: { [name(flagship)]: 2, [name(local)]: 1 }, board: [{ offerId: 9, contract }] },
    };
    return { station, contract, flagship: name(flagship) };
  }

  it("show their cost on the card: flagged, with the public interest on its face and the standing in its detail", () => {
    const { station } = tempted();
    const report = campaignOf(station);
    if (!report) throw new Error("not a campaign");
    const card = contractCards(station, report).cards[0];
    expect(card?.tags.map((t) => t.text)).toContain("Controversial");
    expect(card?.face?.pay).toMatch(/^pays \$\d+\.\dM · costs \d+ interest$/);
    expect(card?.detail?.terms).toMatch(/accepting costs \d+ public interest, and a level of standing with every Flagship sponsor/);
  });

  it("on accepting, take their public interest with news, and lower every Flagship sponsor's standing a level", () => {
    const { station, contract, flagship } = tempted();
    const s = ok(applyCommand(station, { type: "accept-contract", offerId: 9 }));
    const cost = contract.controversial?.publicInterest ?? 0;
    expect(cost).toBeGreaterThan(0);
    expect(campaign(s).publicInterest).toBe(60 - cost);
    expect(campaign(s).news.at(-1)).toMatchObject({ change: -cost });
    expect(campaign(s).news.at(-1)?.text).toMatch(new RegExp(`${flagship} has cooled on the station`));
    expect(campaign(s).standing[flagship]).toBe(1);
    // Others are unmoved.
    expect(Object.values(campaign(s).standing).filter((n) => n === 1)).toHaveLength(2);
    // The Sponsors tab marks the one that cooled.
    const report = campaignOf(s);
    if (!report) throw new Error("not a campaign");
    expect(sponsorsPage(report).cards.find((c) => c.name === flagship)?.progress).toMatch(/Cooled after your controversial work/);
  });
});

describe("a mixed board", () => {
  it("prefers, for a new offer, a kind of work the board isn't showing", () => {
    // A board of Service work only; an orbit's new offer is another kind far more often than not.
    const base = createCampaign(1);
    const service = offered(1, 0, 60).filter((k) => k.work === "service" && !k.retainer);
    let other = 0;
    let fresh = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const board = service.slice(seed % 20, (seed % 20) + 2).map((contract, i) => ({ offerId: 100 + i, contract }));
      const s = { ...base, campaign: { ...campaign(base), board, nextOfferId: 200, random: seed } };
      const added = fillBoard(s, "orbit").board.filter((o) => o.offerId >= 200 && !o.teaser && !o.contract.rush && o.contract.template);
      for (const o of added) {
        fresh += 1;
        if (o.contract.work !== "service") other += 1;
      }
    }
    expect(fresh).toBeGreaterThan(50);
    expect(other / fresh).toBeGreaterThan(0.9);
  });
});
