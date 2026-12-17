// Contracts that run differently (#149): retainers paid each orbit with no end
// date, rush offers gone in an orbit, and programmes of linked steps.
import { describe, expect, it } from "vitest";
import {
  advance,
  afterSteps,
  applyCommand,
  campaignOf,
  capabilityOf,
  CHALLENGE_LAPSE_TICKS,
  CONTRACT_TEMPLATES,
  contractById,
  createCampaign,
  fillBoard,
  generateContract,
  loadStation,
  PROGRAMME,
  PROGRAMMES,
  programmeStep,
  RETAINER,
  RUSH,
  rushContract,
  saveStation,
  sponsorsFor,
  STORY_SPONSORS,
  TICKS_PER_ORBIT,
  type CommandResult,
  type Contract,
  type Station,
} from "./index";
import { randomStream } from "./random";
import { contractCards } from "../ui/contractCards";

const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}: ${result.message}`);
  return result.station;
};
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const newsOf = (station: Station) => campaign(station).news.map((n) => n.text).join("\n");

/** The station with this contract accepted at tick 0. */
function accepted(contract: Contract, station: Station = createCampaign(1)): Station {
  const offered = { ...station, campaign: { ...campaign(station), board: [{ offerId: 9, contract }] } };
  return ok(applyCommand(offered, { type: "accept-contract", offerId: 9 }));
}

/** A retainer on the starting station's 2 crew, paying $2M an orbit; `atLeast` crew more than it has never holds. */
function retainer(atLeast = 2): Contract {
  return {
    ...contractById("sleep-study"),
    id: "retainer-test",
    title: "Retainer test",
    holds: [{ kind: "crew", atLeast }],
    orbits: RETAINER.minOrbits,
    retainer: { perOrbit: 2 },
    reward: { money: 2, publicInterest: 0 },
    penalty: { money: 2 * RETAINER.feeOrbits, publicInterest: 0 },
  };
}

/** Money gained over `ticks` with this contract running, beyond the same station without it. */
function earned(contract: Contract, ticks: number): number {
  const base = createCampaign(1);
  const without = advance(base, ticks);
  const withIt = advance(accepted(contract, base), ticks);
  return campaign(withIt).money - campaign(without).money;
}

describe("a retainer", () => {
  it("has no end date, and pays each orbit its holds are met", () => {
    const s = advance(accepted(retainer()), 10 * TICKS_PER_ORBIT + 1);
    expect(campaign(s).contracts).toHaveLength(1);
    expect(earned(retainer(), 10 * TICKS_PER_ORBIT + 1)).toBeCloseTo(10 * 2, 6);
    // In the money breakdown as a contract payout.
    expect((campaign(s).ledger.at(-1)?.lines ?? []).some((l) => l.source === "payout" && l.title === "Retainer test")).toBe(true);
  });

  it("costs its fee to end within its minimum term, and counts as missed", () => {
    const s = advance(accepted(retainer()), 2 * TICKS_PER_ORBIT);
    const id = campaign(s).contracts[0]?.id ?? 0;
    const ended = ok(applyCommand(s, { type: "abandon-contract", contractId: id }));
    expect(campaign(ended).money - campaign(s).money).toBe(-2 * RETAINER.feeOrbits);
    expect(campaign(ended).outcomes.at(-1)).toMatchObject({ met: false, reason: "abandoned" });
  });

  it("is free to end after its minimum term, counted as met, raising standing", () => {
    const s = advance(accepted(retainer()), RETAINER.minOrbits * TICKS_PER_ORBIT + 5);
    const id = campaign(s).contracts[0]?.id ?? 0;
    const ended = ok(applyCommand(s, { type: "abandon-contract", contractId: id }));
    expect(campaign(ended).money).toBe(campaign(s).money);
    expect(campaign(ended).outcomes.at(-1)).toMatchObject({ met: true, money: 0 });
    expect(campaign(ended).standing["Halden Biomedical"]).toBe(1);
    expect(newsOf(ended)).toMatch(/has ended, as agreed/);
  });

  it("is ended by its sponsor after 2 lapses, with the fee within the term", () => {
    const never = retainer(4);
    const s = advance(accepted(never), 2 * (CHALLENGE_LAPSE_TICKS + 1) + 1);
    expect(campaign(s).contracts).toEqual([]);
    expect(campaign(s).outcomes.at(-1)).toMatchObject({ met: false, reason: "it lapsed twice", money: -2 * RETAINER.feeOrbits });
    // One lapse alone doesn't end it.
    const once = advance(accepted(never), CHALLENGE_LAPSE_TICKS + 2);
    expect(campaign(once).contracts[0]?.retainer).toEqual({ lapses: 1 });
  });

  it("lapsing twice after its term ends it with no fee", () => {
    const s = advance(accepted(retainer()), RETAINER.minOrbits * TICKS_PER_ORBIT + 1);
    const broken = { ...s, campaign: { ...campaign(s), contracts: campaign(s).contracts.map((r) => ({ ...r, contract: { ...r.contract, holds: [{ kind: "crew" as const, atLeast: 4 }] } })) } };
    const ended = advance(broken, 2 * (CHALLENGE_LAPSE_TICKS + 1) + 1);
    expect(campaign(ended).outcomes.at(-1)).toMatchObject({ met: false, money: 0 });
  });

  it("is generated with its pay per orbit and a fee of a few orbits' pay", () => {
    const cap = capabilityOf(createCampaign(1));
    for (const t of CONTRACT_TEMPLATES.filter((t) => t.retainer)) {
      const k = generateContract(t, cap, sponsorsFor(1), randomStream(3).draw, 1);
      expect(k.retainer?.perOrbit).toBeGreaterThan(0);
      expect(k.orbits).toBe(RETAINER.minOrbits);
      expect(k.penalty.money).toBe(Math.round((k.retainer?.perOrbit ?? 0) * RETAINER.feeOrbits * 2) / 2);
      expect(k.rewardChoices).toBeUndefined();
      expect(k.complication).toBeUndefined();
    }
  });

  it("carries on identically after a save", () => {
    const s = advance(accepted(retainer(4)), CHALLENGE_LAPSE_TICKS + 2);
    const loaded = loadStation(saveStation(s));
    expect(loaded).toEqual({ ok: true, station: s });
    if (loaded.ok) expect(advance(loaded.station, TICKS_PER_ORBIT)).toEqual(advance(s, TICKS_PER_ORBIT));
  });
});

describe("rush offers", () => {
  /** An orbit's fill on many boards: the new offers, and the tick they came. */
  const fills = Array.from({ length: 400 }, (_, seed) => {
    const base = createCampaign(1);
    const s = { ...base, tick: TICKS_PER_ORBIT, campaign: { ...campaign(base), board: [], random: seed + 1 } };
    return { station: s, board: fillBoard(s, "orbit").board };
  });

  it("are about one orbit's new offer in eight: flagged Service work, 2 to 4 orbits, withdrawn after one orbit", () => {
    const rush = fills.flatMap((f) => f.board.filter((o) => o.contract.rush));
    expect(rush.length / fills.length).toBeGreaterThan(RUSH.share - 0.05);
    expect(rush.length / fills.length).toBeLessThan(RUSH.share + 0.05);
    for (const o of rush) {
      expect(o.contract.work).toBe("service");
      expect(o.contract.orbits).toBeGreaterThanOrEqual(RUSH.orbits[0]);
      expect(o.contract.orbits).toBeLessThanOrEqual(RUSH.orbits[1]);
      expect(o.withdrawAt).toBe(2 * TICKS_PER_ORBIT);
      expect(o.contract.rewardChoices).toBeUndefined();
    }
  });

  it("pay 1.5 times the usual", () => {
    const t = CONTRACT_TEMPLATES.find((t) => t.id === "crew-health");
    if (!t) throw new Error("no crew-health template");
    const cap = capabilityOf(createCampaign(1));
    const usual = generateContract({ ...t, orbits: RUSH.orbits }, cap, sponsorsFor(1), randomStream(5).draw, 1);
    const rush = rushContract(t, cap, sponsorsFor(1), randomStream(5).draw, 1);
    // Work the station already does pays at most $5M, rushed or not (#222).
    expect(rush.reward.money).toBe(Math.min(5, Math.round(usual.reward.money * RUSH.pay * 2) / 2));
  });

  it("leave the board after their orbit, untaken", () => {
    const f = fills.find((f) => f.board.some((o) => o.contract.rush));
    if (!f) throw new Error("no rush offer drawn");
    const s = { ...f.station, campaign: { ...campaign(f.station), board: f.board, nextOfferId: 100 } };
    const rushId = f.board.find((o) => o.contract.rush)?.offerId;
    expect(campaign(advance(s, TICKS_PER_ORBIT - 1)).board.some((o) => o.offerId === rushId)).toBe(true);
    expect(campaign(advance(s, TICKS_PER_ORBIT)).board.some((o) => o.offerId === rushId)).toBe(false);
  });
});

describe("a programme", () => {
  const start = createCampaign(1);
  const cap = capabilityOf(start);
  const step = (n: number) => programmeStep("meridian-link", n, cap, 1, 50 + n);
  const met = (station: Station, n: number) => afterSteps(station, [{ contract: step(n), met: true, text: "", money: 0, publicInterest: 0 }], cap);

  it("offers its first step on some boards in its chapter, from its sponsor", () => {
    const firsts = Array.from({ length: 60 }, (_, seed) => fillBoard({ ...start, campaign: { ...campaign(start), board: [], random: seed + 1 } }, "fresh").board)
      .flat()
      .filter((o) => o.contract.programme);
    expect(firsts.length).toBeGreaterThan(0);
    for (const o of firsts) {
      expect(o.contract.programme?.step).toBe(0);
      expect(o.contract.sponsor).toBe(PROGRAMMES[o.contract.programme?.id ?? "meridian-link"].sponsor);
    }
  });

  it("brings its next step onto the board when one is met, waiting 4 orbits, not withdrawn as the oldest", () => {
    const s = met(start, 0);
    const next = campaign(s).board.find((o) => o.contract.programme);
    expect(next?.contract.programme).toEqual({ id: "meridian-link", step: 1 });
    expect(next?.contract.template).toBe("ground-relay");
    expect(next?.withdrawAt).toBe(PROGRAMME.waitOrbits * TICKS_PER_ORBIT);
    expect(campaign(s).programmes).toEqual([{ id: "meridian-link", step: 1 }]);
    // New offers come each orbit, but the waiting step stays its 4 orbits.
    const later = advance(s, PROGRAMME.waitOrbits * TICKS_PER_ORBIT - 1);
    expect(campaign(later).board.some((o) => o.offerId === next?.offerId)).toBe(true);
  });

  it("ends, with no penalty, when its waiting step expires", () => {
    const s = met(start, 0);
    const gone = advance(s, PROGRAMME.waitOrbits * TICKS_PER_ORBIT);
    expect(campaign(gone).board.some((o) => o.contract.programme)).toBe(false);
    expect(campaign(gone).programmes).toEqual([]);
    expect(campaign(gone).programmesEnded).toEqual(["meridian-link"]);
    expect(newsOf(gone)).toMatch(/“Meridian Link” has ended: its next step wasn't taken in time/);
    // Never offered again.
    const boards = Array.from({ length: 30 }, (_, seed) => fillBoard({ ...gone, campaign: { ...campaign(gone), board: [], random: seed + 1 } }, "fresh").board).flat();
    expect(boards.some((o) => o.contract.programme?.id === "meridian-link")).toBe(false);
  });

  it("ends when a step is failed", () => {
    const s = afterSteps(met(start, 0), [{ contract: step(1), met: false, text: "", money: 0, publicInterest: 0 }], cap);
    expect(campaign(s).programmesEnded).toEqual(["meridian-link"]);
  });

  it("pays its bonus and raises standing when its last step is met", () => {
    const s = met(met(start, 0), 1);
    const bonus = PROGRAMMES["meridian-link"].bonus;
    expect(campaign(s).money).toBe(campaign(start).money + bonus.money);
    expect(campaign(s).publicInterest).toBe(campaign(start).publicInterest + bonus.publicInterest);
    expect(campaign(s).standing["Meridian Telecom"]).toBe(1);
    expect(campaign(s).programmes).toEqual([]);
    expect(campaign(s).programmesEnded).toEqual(["meridian-link"]);
    expect(newsOf(s)).toMatch(/“Meridian Link” is complete/);
  });

  it("has steps of different kinds of work, 2 to 4 of them, one or two per tier", () => {
    for (const p of Object.values(PROGRAMMES)) {
      const works = p.steps.map((id) => CONTRACT_TEMPLATES.find((t) => t.id === id)?.work);
      expect(works.every((w) => w)).toBe(true);
      expect(p.steps.length).toBeGreaterThanOrEqual(2);
      expect(p.steps.length).toBeLessThanOrEqual(4);
      expect(new Set(works).size).toBe(works.length);
    }
    const perTier = Object.values(PROGRAMMES).reduce<Record<string, number>>((n, p) => {
      const tier = STORY_SPONSORS[p.sponsor]?.tier ?? "none";
      return { ...n, [tier]: (n[tier] ?? 0) + 1 };
    }, {});
    expect(Object.keys(perTier).sort()).toEqual(["flagship", "local", "national"]);
    for (const n of Object.values(perTier)) expect(n === 1 || n === 2).toBe(true);
  });

  it("carries on identically after a save mid-programme", () => {
    const s = met(start, 0);
    const loaded = loadStation(saveStation(s));
    expect(loaded).toEqual({ ok: true, station: s });
    if (loaded.ok) expect(advance(loaded.station, 5 * TICKS_PER_ORBIT)).toEqual(advance(s, 5 * TICKS_PER_ORBIT));
  });
});

describe("the cards", () => {
  it("say a retainer's terms, and flag rush offers, retainers and programme steps", () => {
    const s = accepted(retainer());
    const rush = { ...contractById("sleep-study"), id: "rush-test", title: "Rush test", rush: true as const };
    const step = programmeStep("meridian-link", 1, capabilityOf(s), 1, 60);
    const shown = { ...s, campaign: { ...campaign(s), board: [{ offerId: 20, contract: rush, withdrawAt: TICKS_PER_ORBIT }, { offerId: 21, contract: step, withdrawAt: 4 * TICKS_PER_ORBIT }] } };
    const report = campaignOf(shown);
    if (!report) throw new Error("not a campaign");
    const [running, rushCard, stepCard] = contractCards(shown, report).cards;
    expect(running?.terms).toBe(`$2.0M each orbit its holds are met · Free to end from orbit ${RETAINER.minOrbits + 1}`);
    expect(running?.actions[0]).toMatchObject({ label: "End retainer", title: `Costs a $6.0M fee until orbit ${RETAINER.minOrbits + 1}` });
    expect(running?.tags.map((t) => t.text)).toContain("Retainer");
    expect(rushCard?.tags.map((t) => t.text)).toContain("Rush");
    expect(rushCard?.detail?.withdraw).toBe("A rush offer: withdrawn within the orbit if it isn't taken.");
    expect(stepCard?.tags.map((t) => t.text)).toContain("Meridian Link, step 2 of 2");
    expect(stepCard?.detail?.withdraw).toBe("Waits for you: withdrawn in 4 orbits, ending the programme, if it isn't taken.");
  });
});
