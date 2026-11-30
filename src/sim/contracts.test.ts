import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  BOARD,
  campaignOf,
  CHALLENGE_LAPSE_TICKS,
  contractById,
  CONTRACTS,
  createCampaign,
  createStation,
  loadStation,
  saveStation,
  TICKS_PER_ORBIT,
  type CommandResult,
  type ContractId,
  type Station,
} from "./index";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const report = (station: Station) => {
  const c = campaignOf(station);
  if (!c) throw new Error("not a campaign");
  return c;
};
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
/** A campaign whose board offers exactly this contract. */
const offering = (id: ContractId): Station => {
  const station = createCampaign(1);
  return { ...station, campaign: { ...campaign(station), board: [{ offerId: 99, contract: id }] } };
};
const accept = (station: Station, offerId = 99) => accepted(applyCommand(station, { type: "accept-contract", offerId }));

describe("the contract board", () => {
  it("offers 3 to 5 contracts, the first board including a starter", () => {
    const board = report(createCampaign(1)).board;

    expect(board.length).toBeGreaterThanOrEqual(BOARD.min);
    expect(board.length).toBeLessThanOrEqual(BOARD.max);
    expect(board.some((o) => contractById(o.contract).starter)).toBe(true);
    expect(new Set(board.map((o) => o.contract)).size).toBe(board.length);
  });

  it("is drawn from the seed: the same seed gives the same board, others differ", () => {
    const boards = [1, 2, 3, 4, 5].map((seed) => report(createCampaign(seed)).board.map((o) => o.contract).join());

    expect(report(createCampaign(1)).board).toEqual(report(createCampaign(1)).board);
    expect(new Set(boards).size).toBeGreaterThan(1);
  });

  it("refreshes every few orbits", () => {
    const station = createCampaign(1);
    const before = report(station).board.map((o) => o.offerId);
    const later = advance(station, BOARD.refreshOrbits * TICKS_PER_ORBIT);

    expect(report(later).board.map((o) => o.offerId).some((id) => before.includes(id))).toBe(false);
    expect(report(later).board.length).toBeGreaterThanOrEqual(BOARD.min);
  });

  it("never offers a contract that's already running", () => {
    const running = accept(offering("sleep-study"));
    const later = advance(running, BOARD.refreshOrbits * TICKS_PER_ORBIT);

    expect(report(later).board.map((o) => o.contract)).not.toContain("sleep-study");
  });
});

describe("accepting a contract", () => {
  it("takes it off the board and starts it, showing progress and time left", () => {
    const station = accept(offering("sleep-study"));
    const c = report(station);

    expect(c.board).toEqual([]);
    expect(c.contracts).toEqual([
      expect.objectContaining({ contract: expect.objectContaining({ id: "sleep-study" }), orbitsLeft: contractById("sleep-study").orbits }),
    ]);
    expect(c.contracts[0]?.holds[0]).toMatchObject({ met: true, value: 2 });
  });

  it("is refused for an offer that isn't on the board, and in the sandbox", () => {
    expect(applyCommand(createCampaign(1), { type: "accept-contract", offerId: 12345 })).toMatchObject({ ok: false, reason: "no-such-offer" });
    expect(applyCommand(createStation(), { type: "accept-contract", offerId: 1 })).toMatchObject({ ok: false, reason: "sandbox" });
  });

  it("allows several at once", () => {
    const station = createCampaign(1);
    const two = { ...station, campaign: { ...campaign(station), board: [{ offerId: 1, contract: "sleep-study" as const }, { offerId: 2, contract: "thermal-soak" as const }] } };
    const both = accept(accept(two, 1), 2);

    expect(report(both).contracts).toHaveLength(2);
  });
});

describe("a commercial contract", () => {
  it("pays its reward when its holds last the whole time, with news", () => {
    const contract = contractById("sleep-study");
    const ticks = contract.orbits * TICKS_PER_ORBIT + 1;
    const done = advance(accept(offering("sleep-study")), ticks);
    const without = advance(offering("sleep-study"), ticks);

    expect(report(done).contracts).toEqual([]);
    expect(report(done).completed).toEqual(["sleep-study"]);
    // Funding and costs settle each orbit too; the reward is on top.
    expect(report(done).money).toBeCloseTo(report(without).money + contract.reward.money, 6);
    expect(report(done).news.some((n) => n.text.includes(contract.sponsor) && /complete/i.test(n.text))).toBe(true);
  });

  it("charges its fee when a hold lapses past the grace, with news", () => {
    const contract = contractById("sleep-study");
    // Two crew are needed; move one... there's nowhere off the station, so break it by emptying the station.
    const station = accept(offering("sleep-study"));
    const empty = { ...station, modules: station.modules.map((m) => ({ ...m, crew: 0 })) };
    const money = report(empty).money;
    const failed = advance(empty, CHALLENGE_LAPSE_TICKS + 1);

    expect(report(failed).contracts).toEqual([]);
    expect(report(failed).money).toBeCloseTo(money - contract.penalty.money, 6);
    expect(report(failed).news.at(-1)?.text).toMatch(contract.sponsor);
  });

  it("with a goal, is met as soon as it's reached, counting only what's sent after accepting", () => {
    const station = { ...accept(offering("relay-test")), downlinked: 0 };
    const target = contractById("relay-test").goals[0]?.atLeast ?? 0;
    const sent = advance({ ...station, downlinked: target }, 1);

    expect(report(sent).completed).toEqual(["relay-test"]);
  });

  it("with a goal, is missed when its deadline passes", () => {
    const contract = contractById("relay-test");
    // Accepted long ago: a few ticks from its deadline, rather than simulating all 20 orbits.
    const station = accept(offering("relay-test"));
    const run = campaign(station).contracts[0] as NonNullable<Station["campaign"]>["contracts"][number];
    const nearlyDue = { ...station, campaign: { ...campaign(station), contracts: [{ ...run, acceptedTick: station.tick - contract.orbits * TICKS_PER_ORBIT + 5 }] } };
    const missed = advance(nearlyDue, 6);

    expect(report(missed).contracts).toEqual([]);
    expect(report(missed).completed).toEqual([]);
    expect(report(missed).news.at(-1)?.text).toMatch(/missed/i);
  });

  it("can be abandoned on the same terms as missing it", () => {
    const contract = contractById("sleep-study");
    const station = accept(offering("sleep-study"));
    const id = report(station).contracts[0]?.id ?? 0;
    const dropped = accepted(applyCommand(station, { type: "abandon-contract", contractId: id }));

    expect(report(dropped).contracts).toEqual([]);
    expect(report(dropped).money).toBeCloseTo(report(station).money - contract.penalty.money, 6);
  });

  it("is saved, progress and all", () => {
    const station = advance(accept(offering("thermal-soak")), 321);
    const loaded = loadStation(saveStation(station));

    expect(loaded.ok && loaded.station).toEqual({ ...station, history: [] });
  });
});

describe("contracts as data", () => {
  it("are all known by id", () => {
    for (const c of CONTRACTS) expect(contractById(c.id)).toBe(c);
  });
});

describe("contract rewards", () => {
  it("are small for contracts the starting station already meets: they're a first step, not a living", () => {
    for (const c of CONTRACTS) {
      if (c.kind !== "commercial" || c.goals.length > 0) continue;
      const progress = report(accept(offering(c.id))).contracts[0];
      if (progress?.holds.every((h) => h.met)) expect(c.reward.money).toBeLessThanOrEqual(5);
    }
  });
});

describe("a completed contract", () => {
  it("stays off the board for a while, then can come back", () => {
    const contract = contractById("sleep-study");
    const done = advance(accept(offering("sleep-study")), contract.orbits * TICKS_PER_ORBIT + 1);
    const rest = report(done).resting.find((r) => r.contract === "sleep-study");
    expect(rest?.until).toBeGreaterThan(done.tick);
    // Redraw the board with many different draws, while it rests and after.
    const boards = (tick: number) =>
      Array.from({ length: 12 }, (_, seed) => {
        const redraw = Math.ceil(tick / (BOARD.refreshOrbits * TICKS_PER_ORBIT)) * BOARD.refreshOrbits * TICKS_PER_ORBIT;
        const station = { ...done, tick: redraw - 1, campaign: { ...campaign(done), random: seed + 1 } };
        return report(advance(station, 1)).board.map((o) => o.contract);
      }).flat();

    expect(boards(done.tick + 1)).not.toContain("sleep-study");
    expect(boards((rest?.until ?? 0) + 1)).toContain("sleep-study");
  });
});
