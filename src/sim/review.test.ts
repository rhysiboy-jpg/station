// The Independent review (#201): a crew answer to Scrutiny. A crew member
// spends some orbits on it and the fee is paid up front; once done, the
// bloc's contracts cost no interest for the rest of the spell.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  blocOf,
  campaignOf,
  CHAPTERS,
  contractById,
  createCampaign,
  JOB_TICKS,
  loadStation,
  saveStation,
  sponsorName,
  sponsorsFor,
  STORY_SPONSORS,
  TICKS_PER_ORBIT,
  WORLD,
  type BlocId,
  type CommandResult,
  type Station,
} from "./index";
import { stepChapters } from "./chapters";
import { stepWorld } from "./world";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const ok = (r: CommandResult): Station => {
  if (!r.ok) throw new Error(`${r.reason}: ${r.message}`);
  return r.station;
};

/** Chapter 5 with the Aster Accord under scrutiny for 10 orbits, and one of its contracts running. */
function scrutinised(): Station {
  const c = createCampaign(1);
  const s = stepChapters({ ...c, campaign: { ...campaign(c), chapter: 4, milestonesMet: CHAPTERS[3]?.milestones.map((_, i) => i) ?? [] } });
  const k = campaign(s);
  const sponsor = sponsorsFor(k.seed)
    .filter((x) => x.kind !== "company" && x.tier !== "local")
    .map((x) => sponsorName(x))
    .find((n) => !(n in STORY_SPONSORS) && blocOf(k, n) === ("aster" as BlocId)) as string;
  const contract = { ...contractById("sleep-study"), id: "k1", sponsor, orbits: 99 };
  const taken = ok(applyCommand({ ...s, campaign: { ...k, board: [{ offerId: 90, contract }] } }, { type: "accept-contract", offerId: 90 }));
  const t = campaign(taken);
  const world = { ...(t.world as NonNullable<typeof t.world>), quietUntil: 0, scrutiny: { bloc: "aster" as const, until: s.tick + 10 * TICKS_PER_ORBIT, why: "a weapons test" } };
  return { ...taken, campaign: { ...t, money: 100, publicInterest: 60, world } };
}

const interestAfter = (s: Station, ticks: number) => {
  let x = s;
  for (let i = 0; i < ticks; i++) x = stepWorld({ ...x, tick: x.tick + 1 });
  return campaign(x).publicInterest;
};

describe("the Independent review (#201)", () => {
  it("is queued as a crew job while a bloc the station works for is under scrutiny, its fee paid now", () => {
    const s = scrutinised();
    const queued = ok(applyCommand(s, { type: "queue-review" }));
    const job = campaign(queued).jobs.find((j) => j.kind === "review");
    expect(job).toMatchObject({ duration: JOB_TICKS.review, money: WORLD.scrutiny.reviewMoney, progress: 0 });
    expect(campaign(queued).money).toBeCloseTo(100 - WORLD.scrutiny.reviewMoney, 9);
    expect(campaignOf(queued)?.world.scrutiny?.review).toBe("under way");
    // One at a time.
    expect(applyCommand(queued, { type: "queue-review" })).toMatchObject({ ok: false, reason: "slot-taken" });
  });

  it("isn't offered with no scrutiny, with none of the bloc's contracts running, or without the money", () => {
    const s = scrutinised();
    const k = campaign(s);
    expect(applyCommand({ ...s, campaign: { ...k, world: { ...(k.world as NonNullable<typeof k.world>), scrutiny: undefined } } }, { type: "queue-review" })).toMatchObject({ ok: false, reason: "no-scrutiny" });
    expect(applyCommand({ ...s, campaign: { ...k, contracts: [] } }, { type: "queue-review" })).toMatchObject({ ok: false, reason: "no-scrutiny" });
    expect(applyCommand({ ...s, campaign: { ...k, money: 2 } }, { type: "queue-review" })).toMatchObject({ ok: false, reason: "no-money" });
  });

  it("once done, clears the station's name: the bloc's contracts cost no interest for the rest of the spell, and only one per spell", () => {
    const s = scrutinised();
    const orbit = TICKS_PER_ORBIT;
    // Unreviewed, a running contract costs about 1 interest an orbit.
    expect(60 - interestAfter(s, orbit)).toBeCloseTo(WORLD.scrutiny.interestPerContract, 6);
    let done = ok(applyCommand(s, { type: "queue-review" }));
    done = advance(done, JOB_TICKS.review + 5);
    expect(campaign(done).jobs.some((j) => j.kind === "review")).toBe(false);
    expect(campaign(done).world?.scrutiny?.reviewed).toBe(true);
    expect(campaign(done).news.some((n) => n.text.startsWith("The independent review clears the station's name"))).toBe(true);
    expect(campaignOf(done)?.world.scrutiny?.review).toBe("done");
    const at = campaign(done).publicInterest;
    expect(at - interestAfter(done, orbit)).toBeCloseTo(0, 6);
    expect(applyCommand(done, { type: "queue-review" })).toMatchObject({ ok: false, reason: "no-scrutiny" });
  });

  it("cancelled, or overtaken by the scrutiny's end, gives its fee back", () => {
    const s = scrutinised();
    const queued = ok(applyCommand(s, { type: "queue-review" }));
    const id = campaign(queued).jobs.find((j) => j.kind === "review")?.id ?? -1;
    const cancelled = ok(applyCommand(queued, { type: "cancel-job", jobId: id }));
    expect(campaign(cancelled).money).toBeCloseTo(100, 9);
    // The spell ends first: the review is called off and refunded.
    const k = campaign(queued);
    const ending = { ...queued, campaign: { ...k, world: { ...(k.world as NonNullable<typeof k.world>), scrutiny: { ...(k.world?.scrutiny as NonNullable<NonNullable<typeof k.world>["scrutiny"]>), until: queued.tick + 1 } } } };
    const over = stepWorld({ ...ending, tick: ending.tick + 1 });
    expect(campaign(over).jobs.some((j) => j.kind === "review")).toBe(false);
    expect(campaign(over).money).toBeCloseTo(100, 9);
  });

  it("survives a save and load mid-job, fee and all", () => {
    const queued = advance(ok(applyCommand(scrutinised(), { type: "queue-review" })), 100);
    const loaded = loadStation(saveStation(queued));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(campaign(loaded.station).jobs.find((j) => j.kind === "review")).toEqual(campaign(queued).jobs.find((j) => j.kind === "review"));
    const reviewed = { ...queued, campaign: { ...campaign(queued), world: { ...(campaign(queued).world as NonNullable<Station["campaign"]>["world"] & object), scrutiny: { bloc: "aster" as const, until: queued.tick + 99, why: "x", reviewed: true as const } } } };
    const again = loadStation(saveStation(reviewed));
    expect(again.ok && campaign(again.station).world?.scrutiny?.reviewed).toBe(true);
  });

  it("is named in the news when scrutiny begins", () => {
    expect(WORLD.scrutiny.reviewMoney).toBeGreaterThan(0);
    const s = scrutinised();
    const k = campaign(s);
    const due = { ...s, campaign: { ...k, world: { ...(k.world as NonNullable<typeof k.world>), scrutiny: undefined, scrutinyAt: s.tick + 1, scrutinyBloc: "aster" as const } } };
    const on = stepWorld({ ...due, tick: due.tick + 1 });
    expect(campaign(on).news.at(-1)?.text).toMatch(/An independent review \(\$5M and some crew time\) would clear the station's name\.$/);
  });
});
