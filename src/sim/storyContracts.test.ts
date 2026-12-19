// Story contracts and reward choices (#77, spec: docs/specs/contract-variety.md):
// about one offer in four is a hand-written story contract, some tied to a
// chapter; about one generated commercial contract in four offers a choice of
// reward when it's accepted, paid as chosen.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  campaignOf,
  capabilityOf,
  contractById,
  CONTRACT_TEMPLATES,
  fillBoard,
  createCampaign,
  generateContract,
  loadStation,
  nextRandom,
  saveStation,
  sponsorsFor,
  TICKS_PER_ORBIT,
  UNLOCKS,
  type CommandResult,
  type Contract,
  type Station,
} from "./index";

const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}: ${result.message}`);
  return result.station;
};
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const report = (station: Station) => {
  const c = campaignOf(station);
  if (!c) throw new Error("not a campaign");
  return c;
};
/** Fresh boards for a station, each drawn from a different seed. */
function boards(station: Station, count: number): Contract[][] {
  return Array.from({ length: count }, (_, i) => {
    const before = { ...station, campaign: { ...campaign(station), board: [], random: i * 7919 + 1 } };
    return fillBoard(before, "fresh").board.filter((o) => !o.teaser).map((o) => o.contract);
  });
}
const isStory = (k: Contract) => k.template === undefined;
const inChapter = (station: Station, chapter: number, lab = false): Station => ({
  ...station,
  campaign: { ...campaign(station), chapter, ...(lab ? { arrivals: [{ id: 1, module: "lab" as const }], nextArrivalId: 2 } : {}) },
});

describe("story contracts", () => {
  it("are about one offer in four, over many boards", () => {
    const offers = boards(createCampaign(1), 300).flat();
    const share = offers.filter(isStory).length / offers.length;
    expect(share).toBeGreaterThan(0.18);
    expect(share).toBeLessThan(0.32);
  });

  it("tied to a chapter, come only from that chapter", () => {
    const tied = (k: Contract) => k.fromChapter !== undefined;
    // A lab on the way, so research could be met: still none in chapter 1.
    expect(boards(inChapter(createCampaign(1), 1, true), 200).flat().some(tied)).toBe(false);
    expect(boards(inChapter(createCampaign(1), 2, true), 200).flat().some(tied)).toBe(true);
  });

  it("don't come back while resting, or while running", () => {
    const base = createCampaign(1);
    const station = { ...base, campaign: { ...campaign(base), resting: [{ contract: "thermal-soak", until: 10 ** 9 }] } };
    expect(boards(station, 200).flat().some((k) => k.id === "thermal-soak")).toBe(false);
  });

  it("never share a title with another offer on the board", () => {
    const titled = (offers: Contract[]) => expect(new Set(offers.map((k) => k.title)).size, offers.map((k) => k.title).join()).toBe(offers.length);
    for (const board of boards(createCampaign(1), 300)) titled(board);
    for (let seed = 1; seed <= 300; seed++) titled(report(createCampaign(seed)).board.map((o) => o.contract));
  });

  it("the starter still opens the first board", () => {
    for (const seed of [1, 2, 3, 4, 5]) expect(report(createCampaign(seed)).board.some((o) => o.contract.starter)).toBe(true);
  });
});

describe("a choice of reward", () => {
  it("is offered by about one generated commercial contract in four, never by research", () => {
    const cap = capabilityOf(createCampaign(1));
    let state = 1;
    const draw = () => {
      const r = nextRandom(state);
      state = r.state;
      return r.value;
    };
    const made = Array.from({ length: 2000 }, (_, i) => generateContract(CONTRACT_TEMPLATES[i % CONTRACT_TEMPLATES.length] as (typeof CONTRACT_TEMPLATES)[number], cap, sponsorsFor(1), draw, i));
    // Controversial work never offers a choice (#150): the share is of the rest.
    const commercial = made.filter((k) => k.kind === "commercial" && !k.controversial);
    const share = commercial.filter((k) => k.rewardChoices).length / commercial.length;
    expect(share).toBeGreaterThan(0.2);
    expect(share).toBeLessThan(0.3);
    expect(made.some((k) => k.kind === "research" && k.rewardChoices)).toBe(false);
    for (const k of commercial.filter((x) => x.rewardChoices)) {
      const choices = k.rewardChoices ?? [];
      expect(choices[0]).toEqual({ kind: "money", money: k.reward.money });
      expect(choices.some((r) => r.kind === "interest" && r.publicInterest >= 1)).toBe(true);
      for (const r of choices) if (r.kind === "discount") expect(r.money).toBeLessThanOrEqual(UNLOCKS[r.unlock].price);
    }
  });

  // The starter, which the starting station already meets, offering all three.
  const choosing: Contract = {
    ...contractById("sleep-study"),
    rewardChoices: [
      { kind: "money", money: 6 },
      { kind: "interest", publicInterest: 3 },
      { kind: "discount", unlock: "airlock-module", money: 9 },
    ],
  };
  const offered = (): Station => {
    const base = createCampaign(1);
    return { ...base, campaign: { ...campaign(base), board: [{ offerId: 99, contract: choosing }] } };
  };
  const finished = (reward?: number): Station =>
    advance(ok(applyCommand(offered(), { type: "accept-contract", offerId: 99, ...(reward === undefined ? {} : { reward }) })), choosing.orbits * TICKS_PER_ORBIT + 1);
  const outcome = (station: Station) => report(station).outcomes.at(-1);

  it("pays its money, when money is chosen, or by default", () => {
    expect(outcome(finished(0))).toMatchObject({ met: true, money: 6 });
    expect(outcome(finished())).toMatchObject({ met: true, money: 6 });
  });

  it("pays public interest instead, when that's chosen", () => {
    const done = finished(1);
    expect(outcome(done)).toMatchObject({ met: true, money: 0 });
    expect(report(done).news.some((n) => n.text.includes("+3 public interest"))).toBe(true);
    expect(report(done).publicInterest).toBeGreaterThan(report(finished(0)).publicInterest);
  });

  it("gives money off the next development of an unlock, when that's chosen", () => {
    const done = finished(2);
    expect(outcome(done)).toMatchObject({ met: true, money: 0 });
    expect(campaign(done).discounts).toEqual([{ unlock: "airlock-module", money: 9 }]);
    expect(report(done).unlocks.find((u) => u.id === "airlock-module")?.discount).toBe(9);
    const developed = ok(applyCommand(done, { type: "develop", unlock: "airlock-module" }));
    expect(campaign(done).money - campaign(developed).money).toBeCloseTo(UNLOCKS["airlock-module"].price - 9);
    expect(campaign(developed).discounts).toEqual([]);
  });

  it("pays money off an unlock already developing as money instead", () => {
    const accepted = ok(applyCommand(offered(), { type: "accept-contract", offerId: 99, reward: 2 }));
    const developing = ok(applyCommand({ ...accepted, campaign: { ...campaign(accepted), money: 100 } }, { type: "develop", unlock: "airlock-module" }));
    const done = advance(developing, choosing.orbits * TICKS_PER_ORBIT + 1);
    expect(campaign(done).discounts).toEqual([]);
    // The notice and the news show the cash paid, not $0.0M (#222).
    expect(outcome(done)).toMatchObject({ met: true, money: 9 });
    expect(report(done).news.some((n) => n.text.includes("$9.0M paid, as the airlock module is already"))).toBe(true);
  });

  it("refuses a reward that isn't on offer", () => {
    expect(applyCommand(offered(), { type: "accept-contract", offerId: 99, reward: 3 })).toMatchObject({ ok: false, reason: "no-such-reward" });
  });

  it("is saved, offered and chosen, and money off is saved", () => {
    const accepted = ok(applyCommand(offered(), { type: "accept-contract", offerId: 99, reward: 2 }));
    const done = finished(2);
    for (const station of [offered(), accepted, done]) expect(loadStation(saveStation(station))).toEqual({ ok: true, station });
  });
});
