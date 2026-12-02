// Sponsor standing (#79, spec: docs/specs/contract-variety.md): sponsors
// remember the station. Meeting their contracts raises standing with them,
// failing or abandoning one lowers it, within new, trusted and favoured; and a
// higher standing brings bigger, better-paid offers from them.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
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
  STANDING,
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
const report = (station: Station) => {
  const c = campaignOf(station);
  if (!c) throw new Error("not a campaign");
  return c;
};

/** A one-orbit job for Halden Biomedical: 2 crew aboard, which the starting station has. */
const job: Contract = { ...contractById("sleep-study"), id: "quick", title: "Quick study", orbits: 1 };
const SPONSOR = job.sponsor;
const accepted = (station: Station): Station => ok(applyCommand({ ...station, campaign: { ...campaign(station), board: [{ offerId: 99, contract: job }] } }, { type: "accept-contract", offerId: 99 }));
/** The job taken and seen through: met, or failed with nobody aboard. */
const meet = (station: Station): Station => advance(accepted(station), TICKS_PER_ORBIT + 1);
const fail = (station: Station): Station => {
  const s = accepted(station);
  const empty = advance({ ...s, modules: s.modules.map((m) => ({ ...m, crew: 0 })) }, TICKS_PER_ORBIT + 1);
  // Crew back aboard for the next job.
  return { ...empty, modules: empty.modules.map((m, i) => ({ ...m, crew: s.modules[i]?.crew ?? 0 })) };
};
const level = (station: Station) => report(station).standing[SPONSOR] ?? 0;

describe("standing with a sponsor", () => {
  it("starts new, rises a level with each contract met, and stops at favoured", () => {
    let s = createCampaign(1);
    expect(level(s)).toBe(0);
    s = meet(s);
    expect(level(s)).toBe(1);
    expect(report(s).news.some((n) => n.text.includes(`${SPONSOR} now counts the station as trusted`))).toBe(true);
    s = meet(s);
    expect(level(s)).toBe(2);
    s = meet(s);
    expect(level(s)).toBe(STANDING.levels.length - 1);
  });

  it("falls a level with a contract failed or abandoned, and never below new", () => {
    let s = meet(meet(createCampaign(1)));
    expect(level(s)).toBe(2);
    s = fail(s);
    expect(level(s)).toBe(1);
    const running = accepted(s);
    s = ok(applyCommand(running, { type: "abandon-contract", contractId: campaign(running).contracts[0]?.id ?? 0 }));
    expect(level(s)).toBe(0);
    s = fail(s);
    expect(level(s)).toBe(0);
  });

  it("is saved, and a save from before it loads with every sponsor new", () => {
    const s = meet(createCampaign(1));
    expect(loadStation(saveStation(s))).toEqual({ ok: true, station: s });
    const old = JSON.parse(saveStation(s));
    delete old.station.campaign.standing;
    const loaded = loadStation(JSON.stringify(old));
    expect(loaded.ok && campaign(loaded.station).standing).toEqual({});
  });
});

describe("a favoured sponsor's offers", () => {
  it("ask for more and pay better than a new sponsor's", () => {
    const base = capabilityOf(createCampaign(1));
    const cast = sponsorsFor(1);
    const everyone = Object.fromEntries(Object.values(cast).flat().flatMap((n) => [n, ...CONTRACT_TEMPLATES.map((t) => `${n} ${t.trade ?? ""}`.trim())]).map((n) => [n, 2]));
    const offers = (standing: Record<string, number>) => {
      const made: Contract[] = [];
      for (const template of CONTRACT_TEMPLATES) {
        for (let seed = 1; seed <= 60; seed++) {
          let state = seed;
          const draw = () => {
            const r = nextRandom(state);
            state = r.state;
            return r.value;
          };
          made.push(generateContract(template, { ...base, standing }, cast, draw, seed));
        }
      }
      return made;
    };
    const fresh = offers({});
    const favoured = offers(everyone);
    const total = (ks: Contract[], f: (k: Contract) => number) => ks.reduce((sum, k) => sum + f(k), 0);
    const pay = (k: Contract) => k.reward.money + k.reward.publicInterest;
    const crew = (k: Contract) => k.holds.reduce((n, h) => n + (h.kind === "crew" || h.kind === "racks" ? h.atLeast : 0), 0);
    expect(total(favoured, pay)).toBeGreaterThan(total(fresh, pay) * 1.25);
    expect(total(favoured, crew)).toBeGreaterThan(total(fresh, crew));
    // Still reachable.
    for (const k of favoured) {
      for (const h of k.holds) {
        if (h.kind === "coolerThan") expect(h.celsius).toBeGreaterThanOrEqual(20);
        else if (h.kind === "crew" || h.kind === "racks") expect(h.atLeast).toBeLessThanOrEqual(8);
      }
      for (const g of k.goals) expect(g.atLeast).toBeLessThanOrEqual(Math.max(5, base.downlinkPerOrbit * k.orbits));
    }
  });

  it("come from the station's standing on the board it draws", () => {
    const s = meet(meet(createCampaign(1)));
    expect(capabilityOf(s).standing?.[SPONSOR]).toBe(2);
  });
});
