// Complications (#78, spec: docs/specs/contract-variety.md): about a third of
// generated contracts change partway through. The change comes as a choice,
// take the new terms or carry on with the old, and the old terms hold until
// the player answers.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  BOARD,
  campaignOf,
  capabilityOf,
  contractById,
  CONTRACT_TEMPLATES,
  createCampaign,
  generateContract,
  loadStation,
  nextRandom,
  saveStation,
  sponsorsFor,
  TICKS_PER_ORBIT,
  type CommandResult,
  type Complication,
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

/** Sleep study (2 crew, 6 orbits, $4M), which the starting station meets, with this complication halfway. */
const withComplication = (change: Partial<Complication>): Contract => ({
  ...contractById("sleep-study"),
  complication: { kind: "extension", at: 0.5, text: "Keep the crew aboard 3 orbits longer, for more pay.", orbits: 3, reward: { money: 2, publicInterest: 0 }, ...change },
});
const running = (contract: Contract): Station => {
  const base = createCampaign(1);
  const offered = { ...base, campaign: { ...campaign(base), board: [{ offerId: 99, contract }] } };
  return ok(applyCommand(offered, { type: "accept-contract", offerId: 99 }));
};
const run = (station: Station) => campaign(station).contracts[0];
const HALFWAY = 3 * TICKS_PER_ORBIT;

describe("complications, generated", () => {
  let state = 5;
  const draw = () => {
    const r = nextRandom(state);
    state = r.state;
    return r.value;
  };
  const cap = capabilityOf(createCampaign(1));
  // Retainers have no end date, so nothing to complicate (#149).
  const complicable = CONTRACT_TEMPLATES.filter((t) => !t.retainer);
  const made = Array.from({ length: 3000 }, (_, i) =>
    generateContract(complicable[i % complicable.length] as (typeof CONTRACT_TEMPLATES)[number], cap, sponsorsFor(1), draw, i),
  );

  it("come with about a third of contracts, from every template", () => {
    const share = made.filter((k) => k.complication).length / made.length;
    expect(share).toBeGreaterThan(BOARD.complicationShare - 0.06);
    expect(share).toBeLessThan(BOARD.complicationShare + 0.04);
    for (const t of complicable) expect(made.some((k) => k.template === t.id && k.complication), t.id).toBe(true);
  });

  it("come partway through, in a filled-in sentence, and pay more", () => {
    for (const k of made) {
      const comp = k.complication;
      if (!comp) continue;
      expect(comp.at).toBeGreaterThanOrEqual(0.3);
      expect(comp.at).toBeLessThanOrEqual(0.6);
      expect(comp.text, comp.text).toMatch(/^[A-Z].*\.$/);
      expect(comp.text, comp.text).not.toMatch(/[{}]/);
      expect(comp.reward.money + comp.reward.publicInterest).toBeGreaterThan(0);
      // A tighter demand stays reachable.
      if (comp.hold?.kind === "crew" || comp.hold?.kind === "racks") expect(comp.hold.atLeast).toBeLessThanOrEqual(8);
      if (comp.hold?.kind === "coolerThan") expect(comp.hold.celsius).toBeGreaterThanOrEqual(20);
    }
  });
});

describe("a complication, running", () => {
  it("comes at its point, waits for an answer, and keeps the old terms until then", () => {
    const station = running(withComplication({}));
    expect(run(advance(station, HALFWAY - 2))?.complication).toBeUndefined();
    const come = advance(station, HALFWAY + 1);
    expect(run(come)?.complication).toBe("pending");
    expect(run(come)?.contract.orbits).toBe(6);
    expect(report(come).news.some((n) => n.text.includes("asks to change") && n.text.includes("3 orbits longer"))).toBe(true);
    // Unanswered, it ends on the old terms: 6 orbits, $4M.
    const done = advance(come, 3 * TICKS_PER_ORBIT);
    expect(report(done).outcomes.at(-1)).toMatchObject({ met: true, money: 4 });
  });

  it("taken: an extension runs it longer, for more pay", () => {
    const come = advance(running(withComplication({})), HALFWAY + 1);
    const taken = ok(applyCommand(come, { type: "decide-complication", contractId: run(come)?.id ?? 0, take: true }));
    expect(run(taken)).toMatchObject({ complication: "taken", contract: { orbits: 9, reward: { money: 6 } } });
    // Still running at orbit 6, and paid $6M at orbit 9.
    expect(campaign(advance(taken, 3 * TICKS_PER_ORBIT)).contracts).toHaveLength(1);
    expect(report(advance(taken, 6 * TICKS_PER_ORBIT)).outcomes.at(-1)).toMatchObject({ met: true, money: 6 });
  });

  it("taken: a tighter demand raises its hold; an add-on asks for data sent", () => {
    const tighter = advance(running(withComplication({ kind: "tighter", orbits: 0, hold: { kind: "crew", atLeast: 4 } })), HALFWAY + 1);
    const t = ok(applyCommand(tighter, { type: "decide-complication", contractId: run(tighter)?.id ?? 0, take: true }));
    expect(run(t)?.contract.holds).toEqual([{ kind: "crew", atLeast: 4 }]);
    const addon = advance(running(withComplication({ kind: "addon", orbits: 0, downlinkGB: 5 })), HALFWAY + 1);
    const a = ok(applyCommand(addon, { type: "decide-complication", contractId: run(addon)?.id ?? 0, take: true }));
    const goal = run(a)?.contract.goals[0];
    expect(goal?.kind).toBe("downlinked");
    expect(goal?.atLeast).toBeGreaterThanOrEqual(5);
  });

  it("refused: carries on as agreed, and doesn't come again", () => {
    const come = advance(running(withComplication({})), HALFWAY + 1);
    const refused = ok(applyCommand(come, { type: "decide-complication", contractId: run(come)?.id ?? 0, take: false }));
    expect(run(refused)).toMatchObject({ complication: "refused", contract: { orbits: 6, reward: { money: 4 } } });
    expect(run(advance(refused, TICKS_PER_ORBIT))?.complication).toBe("refused");
    expect(applyCommand(refused, { type: "decide-complication", contractId: run(refused)?.id ?? 0, take: true })).toMatchObject({
      ok: false,
      reason: "no-complication",
    });
    expect(report(advance(refused, 3 * TICKS_PER_ORBIT)).outcomes.at(-1)).toMatchObject({ met: true, money: 4 });
  });

  it("can't be answered before it comes", () => {
    const station = running(withComplication({}));
    expect(applyCommand(station, { type: "decide-complication", contractId: run(station)?.id ?? 0, take: true })).toMatchObject({
      ok: false,
      reason: "no-complication",
    });
  });

  it("is saved, waiting for an answer and once answered", () => {
    const come = advance(running(withComplication({ kind: "tighter", orbits: 0, hold: { kind: "crew", atLeast: 4 } })), HALFWAY + 1);
    const taken = ok(applyCommand(come, { type: "decide-complication", contractId: run(come)?.id ?? 0, take: true }));
    for (const station of [come, taken]) expect(loadStation(saveStation(station))).toEqual({ ok: true, station });
  });
});

describe("complications, coming and taken (#220)", () => {
  it("never come once an experiment has passed and is sending its results", () => {
    const k: Contract = { ...contractById("cool-flames"), complication: { kind: "extension", at: 0.05, text: "More hours, for more pay.", orbits: 2, rackHours: 2, reward: { money: 0, publicInterest: 2 } } };
    const s = running(k);
    const r = run(s);
    if (!r?.experiment) throw new Error("no experiment");
    const sending = { ...s, campaign: { ...campaign(s), contracts: [{ ...r, experiment: { ...r.experiment, sending: { lab: -1, sent: 0 } } }] } };
    const later = advance(sending, k.orbits * 0.1 * TICKS_PER_ORBIT);
    expect(run(later)?.complication).toBeUndefined();
  });

  it("an add-on doesn't end a contract with timed holds before its time", () => {
    const k = withComplication({ kind: "addon", orbits: 0, downlinkGB: 5, text: "Send 5 GB too, for more pay." });
    const due = advance(running(k), HALFWAY + 1);
    expect(run(due)?.complication).toBe("pending");
    const taken = ok(applyCommand(due, { type: "decide-complication", contractId: run(due)?.id ?? 0, take: true }));
    // The data sent at once: the crew hold still runs to the end.
    const sent = advance({ ...taken, downlinked: taken.downlinked + 10 }, 2);
    expect(report(sent).contracts).toHaveLength(1);
    const done = advance(sent, 3 * TICKS_PER_ORBIT);
    expect(report(done).completed.map((c) => c.id)).toContain("sleep-study");
  });
});

