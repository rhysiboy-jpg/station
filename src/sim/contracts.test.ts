import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  BOARD,
  campaignOf,
  CHALLENGE_LAPSE_TICKS,
  contractById,
  CONTRACTS,
  CONTRACT_TEMPLATES,
  fillBoard,
  capabilityOf,
  generateContract,
  sponsorsFor,
  createCampaign,
  createStation,
  loadStation,
  saveStation,
  TICKS_PER_ORBIT,
  type CommandResult,
  type ContractId,
  type Contract,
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
  return { ...station, campaign: { ...campaign(station), board: [{ offerId: 99, contract: contractById(id) }] } };
};
const accept = (station: Station, offerId = 99) => accepted(applyCommand(station, { type: "accept-contract", offerId }));

describe("the contract board", () => {
  it("offers 3 to 4 contracts, the first board including a starter", () => {
    const board = report(createCampaign(1)).board.filter((o) => !o.teaser);

    expect(board.length).toBeGreaterThanOrEqual(BOARD.min);
    expect(board.length).toBeLessThanOrEqual(BOARD.max);
    expect(board.some((o) => o.contract.starter)).toBe(true);
    expect(new Set(board.map((o) => o.contract)).size).toBe(board.length);
  });

  it("is drawn from the seed: the same seed gives the same board, others differ", () => {
    const boards = [1, 2, 3, 4, 5].map((seed) => report(createCampaign(seed)).board.map((o) => o.contract.title).join());

    expect(report(createCampaign(1)).board).toEqual(report(createCampaign(1)).board);
    expect(new Set(boards).size).toBeGreaterThan(1);
  });

  const offersOf = (station: Station) => report(station).board.filter((o) => !o.teaser);
  /** The first campaign advanced orbit by orbit until its board is full. */
  const fullBoard = (): Station => {
    let station = createCampaign(1);
    while (offersOf(station).length < BOARD.max) station = advance(station, TICKS_PER_ORBIT);
    return station;
  };

  it("gains one new offer every orbit, keeping what's there", () => {
    const base = createCampaign(1);
    const kept = offersOf(base).slice(0, 2);
    const station = { ...base, campaign: { ...campaign(base), board: [...kept, ...report(base).board.filter((o) => o.teaser)] } };
    const next = offersOf(advance(station, TICKS_PER_ORBIT));

    expect(next).toHaveLength(3);
    expect(next.slice(0, 2)).toEqual(kept);
    expect(next[2]?.offerId).toBeGreaterThan(Math.max(...kept.map((o) => o.offerId)));
  });

  it("withdraws the oldest offer not taken when a new one arrives on a full board of 4", () => {
    const full = fullBoard();
    const ids = offersOf(full).map((o) => o.offerId);
    const next = offersOf(advance(full, TICKS_PER_ORBIT)).map((o) => o.offerId);

    expect(next).toHaveLength(BOARD.max);
    expect(next).not.toContain(Math.min(...ids));
    expect(next.slice(0, BOARD.max - 1)).toEqual(ids.slice(1));
  });

  it("doesn't count a teaser towards a full board, nor drop it", () => {
    const full = fullBoard();
    const id = CONTRACTS.find((k) => "experiment" in k)?.id as ContractId;
    const teased = { ...full, campaign: { ...campaign(full), board: [{ offerId: 0, contract: contractById(id), teaser: true }, ...campaign(full).board.filter((o) => !o.teaser)] } };
    const next = report(advance(teased, TICKS_PER_ORBIT)).board;

    expect(next.filter((o) => !o.teaser)).toHaveLength(BOARD.max);
    expect(next.find((o) => o.offerId === 0)?.teaser).toBe(true);
  });

  it("is all new after as many orbits as a full board holds, if nothing is taken", () => {
    const full = fullBoard();
    const before = offersOf(full).map((o) => o.offerId);
    const later = advance(full, BOARD.max * TICKS_PER_ORBIT);

    expect(offersOf(later).map((o) => o.offerId).some((id) => before.includes(id))).toBe(false);
  });

  it("never offers a contract that's already running", () => {
    const running = accept(offering("sleep-study"));
    const later = advance(running, BOARD.max * TICKS_PER_ORBIT);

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
    const two = { ...station, campaign: { ...campaign(station), board: [{ offerId: 1, contract: contractById("sleep-study") }, { offerId: 2, contract: contractById("thermal-soak") }] } };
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
    expect(report(done).completed).toEqual([{ id: "sleep-study", kind: "commercial" }]);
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

    expect(report(sent).completed).toEqual([{ id: "relay-test", kind: "commercial" }]);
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
      // A Host contract is never met already: its visitors or payload still have to come and stay.
      if (c.kind !== "commercial" || c.goals.length > 0 || "host" in c) continue;
      const progress = report(accept(offering(c.id))).contracts[0];
      if (progress?.holds.every((h) => h.met)) expect(c.reward.money).toBeLessThanOrEqual(5);
    }
  });
});

describe("a completed contract", () => {
  it("rests its template off the board for a while, then that kind of work can come back", () => {
    // A generated crew contract the starting station already meets (2 crew: the first draw keeps the step at 0).
    const base = createCampaign(1);
    const template = CONTRACT_TEMPLATES.find((t) => t.id === "crew-health");
    if (!template) throw new Error("no crew-health template");
    const contract = generateContract(template, capabilityOf(base), sponsorsFor(1), () => 0, 99);
    const station = { ...base, campaign: { ...campaign(base), board: [{ offerId: 99, contract }] } };
    const offer = { offerId: 99 };
    const done = advance(accepted(applyCommand(station, { type: "accept-contract", offerId: offer.offerId })), contract.orbits * TICKS_PER_ORBIT + 1);
    const rest = report(done).resting.find((r) => r.contract === "crew-health");
    expect(rest?.until).toBeGreaterThan(done.tick);
    // Fresh boards with many different draws, while it rests and after.
    const boards = (from: Station) =>
      Array.from({ length: 40 }, (_, seed) => fillBoard({ ...from, campaign: { ...campaign(from), board: [], random: seed + 1 } }, "fresh").board.map((o) => o.contract.template)).flat();
    const rested = advance(done, (rest?.until ?? 0) + 1 - done.tick);

    expect(boards(done)).not.toContain("crew-health");
    expect(boards(rested)).toContain("crew-health");
  });
});

describe("a board the station can meet", () => {
  const research = (k: Contract) => k.experiment !== undefined;
  /** The starting campaign with a lab arriving, waiting for a port. */
  const labComing = (station: Station): Station => ({
    ...station,
    campaign: { ...campaign(station), arrivals: [{ id: 1, module: "lab" }], nextArrivalId: 2 },
  });

  it("in chapter 2, offers no research contract before a lab, except one greyed teaser", () => {
    let teasers = 0;
    for (const seed of [1, 2, 3, 4]) {
      const base = createCampaign(seed);
      const two = { ...base, campaign: { ...campaign(base), chapter: 2 } };
      // Chapter 2's fresh board, and four orbits of new offers, with no lab.
      const board = report(advance({ ...two, campaign: { ...campaign(two), ...fillBoard(two, "fresh") } }, BOARD.max * TICKS_PER_ORBIT)).board;
      expect(board.filter((o) => !o.teaser).some((o) => research(o.contract))).toBe(false);
      expect(board.filter((o) => o.teaser).length).toBeLessThanOrEqual(BOARD.teasers);
      for (const o of board.filter((x) => x.teaser)) expect(research(o.contract)).toBe(true);
      teasers += board.filter((o) => o.teaser).length;
    }
    expect(teasers).toBeGreaterThan(0);
  });

  it("won't take a teaser until the station could meet it", () => {
    const id = CONTRACTS.find((k) => "experiment" in k)?.id as ContractId;
    const station = createCampaign(1);
    const teased = { ...station, campaign: { ...campaign(station), board: [{ offerId: 99, contract: contractById(id), teaser: true }] } };

    expect(applyCommand(teased, { type: "accept-contract", offerId: 99 })).toMatchObject({ ok: false, reason: "not-yet" });
    expect(applyCommand(labComing(teased), { type: "accept-contract", offerId: 99 })).toMatchObject({ ok: true });
  });

  it("makes a teaser a full offer at the next orbit once a lab is on its way", () => {
    const id = CONTRACTS.find((k) => "experiment" in k)?.id as ContractId;
    const station = createCampaign(1);
    const teased = labComing({ ...station, campaign: { ...campaign(station), board: [{ offerId: 99, contract: contractById(id), teaser: true }] } });

    const next = advance(teased, TICKS_PER_ORBIT);
    expect(report(next).board.find((o) => o.contract.id === id)?.teaser).toBeUndefined();
  });

  it("adds an orbit's new offer from contracts it could meet, none resting", () => {
    // Take what it can meet, up to the limit, so the board is empty but for any teaser.
    let station = createCampaign(1);
    for (const o of report(station).board.filter((x) => !x.teaser).slice(0, report(station).runningLimit)) station = accepted(applyCommand(station, { type: "accept-contract", offerId: o.offerId }));
    // Past the limit, what's left is cleared.
    const cleared = { ...station, campaign: { ...campaign(station), board: campaign(station).board.filter((o) => o.teaser) } };
    const resting = { ...cleared, campaign: { ...campaign(cleared), resting: [{ contract: "optics-coating", until: 10 * TICKS_PER_ORBIT }] } };
    expect(report(resting).board.filter((o) => !o.teaser)).toEqual([]);

    const next = advance(resting, TICKS_PER_ORBIT);
    const offers = report(next).board.filter((o) => !o.teaser);
    // What it could offer after the orbit: chapter 1, no research, nothing running or resting (a contract
    // that failed in the orbit doesn't rest, so it can come back).
    const away = [...report(next).contracts.map((k) => k.contract.template ?? k.contract.id), ...report(next).resting.map((r) => r.contract)];
    const pool = CONTRACT_TEMPLATES.filter((t) => t.fromChapter <= 1 && !away.includes(t.id) && t.demands.every((d) => d.kind !== "experiment"));
    expect(pool.length).toBeGreaterThan(0);
    expect(offers.length).toBe(Math.min(1, pool.length));
    for (const o of offers) {
      expect(research(o.contract)).toBe(false);
      expect(o.contract.template).not.toBe("optics-coating");
      expect(away).not.toContain(o.contract.template);
    }
  });

  it("keeps teasers through a save", () => {
    const id = CONTRACTS.find((k) => "experiment" in k)?.id as ContractId;
    const station = createCampaign(1);
    const teased = { ...station, campaign: { ...campaign(station), board: [{ offerId: 99, contract: contractById(id), teaser: true }] } };
    const loaded = loadStation(saveStation(teased));

    expect(loaded.ok && report(loaded.station).board).toEqual([{ offerId: 99, contract: contractById(id), teaser: true }]);
  });
});

describe("contract progress and outcomes", () => {
  /** Sleep study running, with the crew moved out of the habitat into its escape vehicle... and gone. */
  const empty = (station: Station): Station => ({ ...station, modules: station.modules.map((m) => ({ ...m, crew: 0 })) });

  it("reports the share of its length used, and how long each hold has been broken", () => {
    const running = accept(offering("sleep-study"));
    const half = advance(running, 3 * TICKS_PER_ORBIT);
    const k = report(half).contracts[0];
    expect(k?.elapsed).toBeCloseTo(0.5, 6);
    expect(k?.holds[0]?.brokenTicks).toBe(0);

    const broken = advance(empty(half), 10);
    expect(report(broken).contracts[0]?.holds[0]).toMatchObject({ met: false, brokenTicks: 10 });
  });

  it("records a met contract as an outcome: what it paid, and no reason", () => {
    const done = advance(accept(offering("sleep-study")), contractById("sleep-study").orbits * TICKS_PER_ORBIT);

    expect(report(done).outcomes).toEqual([
      expect.objectContaining({ title: "Sleep study", sponsor: "Halden Biomedical", met: true, reason: null, money: contractById("sleep-study").reward.money }),
    ]);
  });

  it("records a failed contract as an outcome, saying why and what it cost", () => {
    const failed = advance(empty(accept(offering("sleep-study"))), CHALLENGE_LAPSE_TICKS + 2);
    const outcome = report(failed).outcomes.at(-1);

    expect(outcome).toMatchObject({ title: "Sleep study", met: false, money: -contractById("sleep-study").penalty.money });
    expect(outcome?.reason).toMatch(/broke for too long/);
    expect(outcome?.reason).toMatch(/crew/i);
  });

  it("keeps outcomes through a save", () => {
    const done = advance(accept(offering("sleep-study")), contractById("sleep-study").orbits * TICKS_PER_ORBIT);
    const loaded = loadStation(saveStation(done));

    expect(loaded.ok && report(loaded.station).outcomes).toEqual(report(done).outcomes);
  });
});

describe("contracts carried in full", () => {
  it("are saved whole on offers and running contracts, and come back the same", () => {
    const running = accept(offering("sleep-study"));
    const loaded = loadStation(saveStation(running));

    expect(loaded.ok && report(loaded.station).contracts[0]?.contract).toEqual(contractById("sleep-study"));
    expect(loaded.ok && campaign(loaded.station).contracts).toEqual(campaign(running).contracts);
  });

  it("load from saves that listed them by id, and keep running", () => {
    const running = accept(offering("sleep-study"));
    // The older form: offers, runs and met contracts named by id.
    const old = JSON.parse(saveStation(running));
    old.station.campaign.contracts = old.station.campaign.contracts.map((r: { contract: { id: string } }) => ({ ...r, contract: r.contract.id }));
    old.station.campaign.board = old.station.campaign.board.map((o: { contract: { id: string } }) => ({ ...o, contract: o.contract.id }));
    old.station.campaign.completed = ["thermal-soak"];
    const loaded = loadStation(JSON.stringify(old));
    if (!loaded.ok) throw new Error(loaded.message);

    expect(campaign(loaded.station).contracts[0]?.contract).toEqual(contractById("sleep-study"));
    expect(campaign(loaded.station).completed).toEqual([{ id: "thermal-soak", kind: "commercial" }]);
    const done = advance(loaded.station, contractById("sleep-study").orbits * TICKS_PER_ORBIT);
    expect(report(done).outcomes.at(-1)).toMatchObject({ title: "Sleep study", met: true });
  });

  it("refuse a saved contract that's broken", () => {
    const old = JSON.parse(saveStation(accept(offering("sleep-study"))));
    old.station.campaign.contracts[0].contract.holds = [{ kind: "nonsense" }];

    expect(loadStation(JSON.stringify(old))).toMatchObject({ ok: false });
  });
});
