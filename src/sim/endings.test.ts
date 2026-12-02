// One contract-ending module and one board-filling module (#93). Every way a
// contract ends goes through the same consequences, abandoning included; and a
// fresh board and an orbit's new offer are filled by the same rules.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  campaignOf,
  contractById,
  createCampaign,
  fillBoard,
  TICKS_PER_ORBIT,
  type CommandResult,
  type Contract,
  type Station,
} from "./index";

const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}: ${result.message}`);
  return result.station;
};
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;

describe("a contract ending", () => {
  // A one-orbit job for Halden Biomedical, 2 crew aboard.
  const job: Contract = { ...contractById("sleep-study"), id: "quick", title: "Quick study", orbits: 1 };
  const running = (): Station => {
    const base = createCampaign(1);
    return ok(applyCommand({ ...base, campaign: { ...campaign(base), board: [{ offerId: 99, contract: job }] } }, { type: "accept-contract", offerId: 99 }));
  };

  it("abandoned: writes an outcome notice, charges the fee, and moves standing as missing does", () => {
    const s = running();
    const abandoned = ok(applyCommand(s, { type: "abandon-contract", contractId: campaign(s).contracts[0]?.id ?? 0 }));
    const out = campaign(abandoned).outcomes.at(-1);
    expect(out).toMatchObject({ title: "Quick study", met: false, reason: "abandoned", money: -job.penalty.money });
    expect(campaign(abandoned).money).toBeCloseTo(campaign(s).money - job.penalty.money);
    expect(campaign(abandoned).contracts).toEqual([]);

    // Missed (nobody aboard): the same fee, and the same move in standing.
    const empty = { ...s, modules: s.modules.map((m) => ({ ...m, crew: 0 })) };
    const missed = campaignOf(advance(empty, TICKS_PER_ORBIT + 1));
    expect(missed?.outcomes.at(-1)).toMatchObject({ met: false, money: -job.penalty.money });
    expect(campaign(abandoned).standing[job.sponsor] ?? 0).toBe(missed?.standing[job.sponsor] ?? 0);
  });

  it("only a met contract rests its kind of work", () => {
    const s = running();
    const abandoned = ok(applyCommand(s, { type: "abandon-contract", contractId: campaign(s).contracts[0]?.id ?? 0 }));
    expect(campaign(abandoned).resting).toEqual([]);
    const met = advance(s, TICKS_PER_ORBIT + 1);
    expect(campaign(met).resting.map((r) => r.contract)).toEqual(["quick"]);
  });
});

describe("filling the board", () => {
  /** A campaign some way in, with work running and resting, in a chapter. */
  const midway = (seed: number, chapter: number): Station => {
    const base = createCampaign(seed);
    const c = campaign(base);
    return {
      ...base,
      campaign: {
        ...c,
        chapter,
        random: seed * 7919,
        contracts: [{ id: 1, contract: contractById("thermal-soak"), acceptedTick: 0, downlinkedAtStart: 0, lapses: [0] }],
        resting: [{ contract: "crew-health", until: 10 ** 9 }],
        arrivals: chapter > 1 ? [{ id: 1, module: "lab" as const }] : [],
      },
    };
  };
  const rules = (station: Station, board: Contract[]) => {
    const keys = board.map((k) => k.template ?? k.id);
    expect(new Set(keys).size, keys.join()).toBe(keys.length);
    expect(new Set(board.map((k) => k.title)).size).toBe(board.length);
    expect(keys).not.toContain("thermal-soak");
    expect(keys).not.toContain("crew-health");
    for (const k of board) expect(k.fromChapter ?? 1).toBeLessThanOrEqual(campaign(station).chapter);
  };

  it("a fresh board and an orbit's new offer obey the same rules", () => {
    for (let seed = 1; seed <= 80; seed++) {
      for (const chapter of [1, 2]) {
        const s = midway(seed, chapter);
        const fresh = fillBoard(s, "fresh");
        rules(s, fresh.board.map((o) => o.contract));
        // An orbit's new offer after two offers were taken.
        const taken = { ...s, campaign: { ...campaign(s), ...fresh, board: fresh.board.slice(2) } };
        const topped = fillBoard(taken, "orbit");
        rules(s, topped.board.map((o) => o.contract));
        expect(topped.board.filter((o) => !o.teaser).length).toBeLessThanOrEqual(taken.campaign.board.filter((o) => !o.teaser).length + 1);
        // What it kept is still there, first.
        expect(topped.board.slice(0, taken.campaign.board.length).map((o) => o.offerId)).toEqual(taken.campaign.board.map((o) => o.offerId));
      }
    }
  });

  it("a new chapter's board can offer that chapter's work", () => {
    const s = midway(3, 1);
    const next = fillBoard(s, "fresh", 2);
    const later = Array.from({ length: 40 }, (_, i) => fillBoard({ ...s, campaign: { ...campaign(s), random: i + 1 } }, "fresh", 2).board).flat();
    expect(next.board.length).toBeGreaterThan(0);
    expect(later.some((o) => (o.contract.fromChapter ?? 0) === 2 || CHAPTER_TWO.includes(o.contract.template ?? ""))).toBe(true);
  });
});

const CHAPTER_TWO = ["protein-crystals", "combustion", "cell-culture"];
