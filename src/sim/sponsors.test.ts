// Sponsors (#145): tiers opened by public interest, leanings with a bonus,
// and a voice from data.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  campaignOf,
  capabilityOf,
  CAST_TIERS,
  contractById,
  CONTRACT_TEMPLATES,
  CONTRACTS,
  createCampaign,
  fillBoard,
  generateContract,
  loadStation,
  nextRandom,
  saveStation,
  SPONSOR_TIERS,
  SPONSOR_VOICES,
  CONTRACTOR_VOICE,
  SPONSOR_WORDS,
  sponsorByName,
  sponsorName,
  sponsorsFor,
  STORY_SPONSORS,
  TICKS_PER_ORBIT,
  type CommandResult,
  type Contract,
  type Sponsor,
  type Station,
} from "./index";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}: ${result.message}`);
  return result.station;
};
const stream = (seed: number) => {
  let state = seed;
  return () => {
    const r = nextRandom(state);
    state = r.state;
    return r.value;
  };
};

/** Contracts generated from every template, many times, at this public interest, from this cast. */
function made(publicInterest: number, cast: readonly Sponsor[] = sponsorsFor(1)): Contract[] {
  const cap = { ...capabilityOf(createCampaign(1)), publicInterest };
  return CONTRACT_TEMPLATES.flatMap((t) => Array.from({ length: 40 }, (_, i) => generateContract(t, cap, cast, stream(i + 1), i)));
}

describe("a campaign's cast of sponsors", () => {
  const cast = sponsorsFor(1);

  it("has six of each kind: three Local, two National and one Flagship; and two National contractors (#150)", () => {
    for (const kind of Object.keys(SPONSOR_WORDS)) expect(cast.filter((s) => s.kind === kind).map((s) => s.tier)).toEqual(kind === "contractor" ? ["national", "national"] : CAST_TIERS);
    expect(new Set(cast.map((s) => sponsorName(s))).size).toBe(cast.length);
  });

  it("gives each a leaning: two kinds of work, rewarding what suits the first", () => {
    const suits = { service: "reliability", build: "speed", host: "reliability", experiment: "quality" } as const;
    for (const s of cast) {
      expect(s.works).toHaveLength(2);
      expect(s.works[0]).not.toBe(s.works[1]);
      expect(s.rewards).toBe(suits[s.works[0] as keyof typeof suits]);
    }
  });

  it("is the same every time for a seed, and found again by name", () => {
    expect(sponsorsFor(5)).toEqual(sponsorsFor(5));
    for (const s of cast) {
      const name = sponsorName(s, s.kind === "company" ? "Optics" : undefined);
      expect(sponsorByName(cast, name), name).toMatchObject({ tier: s.tier, rewards: s.rewards });
    }
    expect(sponsorByName(cast, "Aurelian Space Agency")).toEqual(STORY_SPONSORS["Aurelian Space Agency"]);
  });
});

describe("sponsor tiers", () => {
  const tiersOf = (ks: Contract[]) => new Set(ks.map((k) => k.tier));

  it("offer only once public interest opens them: Local always, National from 40, Flagship from 65", () => {
    expect(SPONSOR_TIERS.national.publicInterest).toBe(40);
    expect(SPONSOR_TIERS.flagship.publicInterest).toBe(65);
    expect(tiersOf(made(0))).toEqual(new Set(["local"]));
    expect(tiersOf(made(39))).toEqual(new Set(["local"]));
    expect(tiersOf(made(40))).toEqual(new Set(["local", "national"]));
    expect(tiersOf(made(65))).toEqual(new Set(["local", "national", "flagship"]));
  });

  it("hold back a story contract until its sponsor's tier is open", () => {
    const aurelian: string[] = CONTRACTS.filter((k) => STORY_SPONSORS[k.sponsor]?.tier === "national").map((k) => k.id);
    expect(aurelian.length).toBeGreaterThan(0);
    const boards = (publicInterest: number) => {
      const base = createCampaign(1);
      const lab = { ...base, modules: [...base.modules, { ...base.modules[0], id: 99, type: "lab" as const, position: { x: 9, y: 9 } }] } as Station;
      return Array.from({ length: 40 }, (_, seed) =>
        fillBoard({ ...lab, campaign: { ...campaign(lab), chapter: 2, publicInterest, board: [], random: seed + 1 } }, "fresh", 2).board.map((o) => o.contract.id),
      ).flat();
    };
    for (const id of aurelian) expect(boards(30)).not.toContain(id);
    expect(boards(50).some((id) => aurelian.includes(id))).toBe(true);
  });

  it("pay more, the bigger the tier", () => {
    const cast = sponsorsFor(1);
    const only = (tier: Sponsor["tier"]) => made(100, cast.filter((s) => s.tier === tier));
    const pay = (ks: Contract[]) => ks.reduce((sum, k) => sum + k.reward.money + k.reward.publicInterest, 0);
    expect(pay(only("national"))).toBeGreaterThan(pay(only("local")) * 1.3);
    expect(pay(only("flagship"))).toBeGreaterThan(pay(only("national")) * 1.3);
  });
});

describe("a sponsor's leaning", () => {
  it("puts a bonus on a contract only where its work can earn it", () => {
    for (const k of made(100)) {
      if (!k.bonus) continue;
      if (k.bonus.for === "quality") expect(k.work).toBe("experiment");
      if (k.bonus.for === "reliability") expect(k.holds.length).toBeGreaterThan(0);
      expect(k.bonus.money + k.bonus.publicInterest).toBeGreaterThan(0);
    }
    expect(made(100).some((k) => k.bonus)).toBe(true);
  });

  /** The starting campaign running a contract. */
  const running = (contract: Contract) => {
    const base = createCampaign(1);
    return ok(applyCommand({ ...base, campaign: { ...campaign(base), board: [{ offerId: 9, contract }] } }, { type: "accept-contract", offerId: 9 }));
  };
  const fitAntenna = (station: Station): Station => ({
    ...station,
    modules: station.modules.map((m) => (m.type === "truss" ? { ...m, hardpoints: m.hardpoints.map((e) => e ?? "antenna") } : m)),
  });
  const build: Contract = {
    ...contractById("sleep-study"),
    id: "b",
    work: "build",
    title: "Relay mast",
    orbits: 8,
    holds: [{ kind: "fitted", equipment: "antenna", atLeast: 1 }],
    reward: { money: 8, publicInterest: 0 },
    tier: "local",
    bonus: { for: "speed", money: 1.5, publicInterest: 0 },
  };

  it("pays a speed bonus for finishing with a quarter of the time left, and not later", () => {
    const early = advance(fitAntenna(advance(running(build), TICKS_PER_ORBIT)), 2);
    expect(campaign(early).outcomes.at(-1)).toMatchObject({ met: true, money: 9.5 });
    expect(campaign(early).news.some((n) => n.text.includes("$1.5M more for finishing early"))).toBe(true);

    const late = advance(fitAntenna(advance(running(build), 7 * TICKS_PER_ORBIT)), 2);
    expect(campaign(late).outcomes.at(-1)).toMatchObject({ met: true, money: 8 });
  });

  it("pays a reliability bonus only if no hold ever lapsed", () => {
    const steady: Contract = { ...contractById("sleep-study"), id: "s", orbits: 2, tier: "local", bonus: { for: "reliability", money: 1, publicInterest: 0 } };
    const kept = advance(running(steady), 2 * TICKS_PER_ORBIT + 1);
    expect(campaign(kept).outcomes.at(-1)).toMatchObject({ met: true, money: 5 });

    // One crew member away for a moment: a lapse, forgiven, but the bonus is lost.
    const start = running(steady);
    const away = { ...start, modules: start.modules.map((m) => (m.type === "habitat" ? { ...m, crew: 1 } : m)) };
    const back = advance(away, 3);
    const lapsed = advance({ ...back, modules: back.modules.map((m) => (m.type === "habitat" ? { ...m, crew: 2 } : m)) }, 2 * TICKS_PER_ORBIT);
    expect(campaign(lapsed).outcomes.at(-1)).toMatchObject({ met: true, money: 4 });
  });

  it("and the sponsor's thanks, in its tier's voice, when met", () => {
    const steady: Contract = { ...contractById("sleep-study"), id: "s", orbits: 1, tier: "flagship" };
    const done = advance(running(steady), TICKS_PER_ORBIT + 1);
    expect(SPONSOR_VOICES.flagship.thanks.some((t) => campaign(done).news.some((n) => n.text.endsWith(t)))).toBe(true);
  });
});

describe("a sponsor's voice", () => {
  it("is drawn from its tier's words, in data", () => {
    // Controversial work speaks plainly (#150).
    for (const k of made(100)) expect((k.controversial ? CONTRACTOR_VOICE : SPONSOR_VOICES[k.tier ?? "local"]).pitches, k.id).toContain(k.pitch);
  });

  it("never names a real organisation", () => {
    const real = /\b(NASA|ESA|JAXA|ISRO|CNSA|Roscosmos|SpaceX|Blue Origin|Boeing|Airbus|Lockheed|Northrop|Axiom|Bigelow|Virgin|MIT|Caltech|Oxford|Cambridge|Harvard)\b/i;
    const words = JSON.stringify([SPONSOR_WORDS, SPONSOR_VOICES, CONTRACT_TEMPLATES, CONTRACTS, Object.keys(STORY_SPONSORS)]);
    expect(words).not.toMatch(real);
  });
});

describe("the sponsors met", () => {
  it("are listed once their contract is accepted, with tier, leaning and standing, and saved", () => {
    const base = createCampaign(1);
    const generated = generateContract(CONTRACT_TEMPLATES[0] as (typeof CONTRACT_TEMPLATES)[number], capabilityOf(base), sponsorsFor(campaign(base).seed), stream(3), 1);
    expect(campaignOf(base)?.sponsors).toEqual([]);
    const accepted = ok(applyCommand({ ...base, campaign: { ...campaign(base), board: [{ offerId: 9, contract: generated }] } }, { type: "accept-contract", offerId: 9 }));
    const [met] = campaignOf(accepted)?.sponsors ?? [];
    expect(met).toMatchObject({ name: generated.sponsor, tier: generated.tier, standing: 0 });
    expect(met?.works).toHaveLength(2);

    const loaded = loadStation(saveStation(accepted));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(campaign(loaded.station).contracts[0]?.contract).toEqual(generated);
    expect(campaignOf(loaded.station)?.sponsors).toEqual(campaignOf(accepted)?.sponsors);
  });
});
