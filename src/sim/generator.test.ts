// Contract templates (spec: docs/specs/contract-variety.md, content rule C2):
// thousands of contracts generated across every template, seed and a range of
// station capabilities, each checked against the contract rules; and the board
// built from them.
import { describe, expect, it } from "vitest";
import {
  advance,
  BOARD,
  campaignOf,
  capabilityOf,
  COLDEST_TARGET,
  CONTRACT_TEMPLATES,
  createCampaign,
  generateContract,
  nextRandom,
  sponsorsFor,
  TICKS_PER_ORBIT,
  type Capability,
  type Contract,
  type Station,
} from "./index";

const seeded = (seed: number) => {
  let state = seed >>> 0;
  return () => {
    const r = nextRandom(state);
    state = r.state;
    return r.value;
  };
};

const capabilities: Capability[] = [];
for (const crew of [0, 2, 4, 6])
  for (const racks of [0, 2, 5])
    for (const lab of [false, true])
      for (const downlinkPerOrbit of [4.6, 9.2])
        for (const hottest of [21, 24, 27]) {
          // A layout too: equipment fitted, free hardpoints and docking ports, modules and how warm they run.
          const i = capabilities.length;
          capabilities.push({
            crew,
            racks,
            lab,
            downlinkPerOrbit,
            hottest,
            unlocks: [],
            fitted: { antenna: i % 3, "solar-panel": (i >> 1) % 3 },
            freeHardpoints: i % 4,
            freePorts: i % 3,
            modules: lab ? { habitat: 1, "life-support": 1, lab: 1 } : i % 5 === 0 ? {} : { habitat: 1, "life-support": 1 },
            warmest: { habitat: hottest - 1, "life-support": hottest, lab: hottest - 2 },
          });
        }

/** Every template filled in for every capability, across several seeds. */
const generated: { template: (typeof CONTRACT_TEMPLATES)[number]; cap: Capability; contract: Contract }[] = [];
for (const template of CONTRACT_TEMPLATES) {
  for (const [i, cap] of capabilities.entries()) {
    for (const seed of [1, 7, 42]) {
      const draw = seeded(seed * 1000 + i);
      generated.push({ template, cap, contract: generateContract(template, cap, sponsorsFor(seed), draw, i) });
    }
  }
}

describe("contracts generated from templates", () => {
  it(`are thousands, from every template (${generated.length})`, () => {
    expect(generated.length).toBeGreaterThan(2000);
    expect(new Set(generated.map((g) => g.template.id)).size).toBe(CONTRACT_TEMPLATES.length);
  });

  it("have a one-sentence brief of 120 characters or less, with every blank filled", () => {
    for (const { contract } of generated) {
      expect(contract.brief.length, contract.brief).toBeLessThanOrEqual(120);
      expect(contract.brief, contract.brief).toMatch(/^[A-Z].*\.$/);
      expect(contract.brief, contract.brief).not.toMatch(/[{}]/);
      expect(contract.brief.slice(0, -1), contract.brief).not.toMatch(/\. /);
    }
  });

  it("ask in round numbers: crew and racks in 2s, whole degrees, data in 5 GB steps, money in $0.5M", () => {
    for (const { contract } of generated) {
      for (const h of contract.holds) {
        if (h.kind === "coolerThan") expect(Number.isInteger(h.celsius)).toBe(true);
        else if (h.kind === "crew" || h.kind === "racks") expect(h.atLeast % 2).toBe(0);
      }
      for (const g of contract.goals) expect(g.atLeast % 5).toBe(0);
      expect((contract.reward.money * 2) % 1).toBe(0);
      expect((contract.penalty.money * 2) % 1).toBe(0);
    }
  });

  it("are reachable with what the station has or can order", () => {
    for (const { cap, contract } of generated) {
      for (const h of contract.holds) {
        if (h.kind === "crew") expect(h.atLeast).toBeLessThanOrEqual(8);
        if (h.kind === "racks") expect(h.atLeast).toBeLessThanOrEqual(8);
        // Cooling holds modules at the 21 °C set point, so nothing colder than 22 °C (#117).
        if (h.kind === "coolerThan" || h.kind === "moduleCooler") expect(h.celsius).toBeGreaterThanOrEqual(COLDEST_TARGET);
      }
      // Data: no more than its antennas (or one it orders) could send in the time.
      for (const g of contract.goals) expect(g.atLeast).toBeLessThanOrEqual(Math.max(5, cap.downlinkPerOrbit * contract.orbits));
    }
  });

  it("size layout-based holds to the station's layout, never past what it could fit, free or keep cool", () => {
    const kinds = new Set<string>();
    for (const { cap, contract } of generated) {
      for (const h of contract.holds) {
        kinds.add(h.kind);
        if (h.kind === "fitted") {
          const have = cap.fitted?.[h.equipment] ?? 0;
          expect(h.atLeast).toBeGreaterThanOrEqual(1);
          expect(h.atLeast).toBeLessThanOrEqual(Math.max(1, have + (cap.freeHardpoints ?? 0)));
          expect(h.atLeast - have).toBeLessThanOrEqual(2);
        }
        if (h.kind === "portsFree") {
          expect(h.atLeast).toBeGreaterThanOrEqual(1);
          expect(h.atLeast).toBeLessThanOrEqual(Math.max(1, cap.freePorts ?? 0));
        }
        if (h.kind === "moduleCooler") {
          expect(h.celsius).toBeGreaterThanOrEqual(COLDEST_TARGET);
          expect(h.celsius).toBeLessThanOrEqual(26);
        }
        // A module the station has, when it has one of those asked about.
        if (h.kind === "online" || h.kind === "moduleCooler") {
          const template = CONTRACT_TEMPLATES.find((t) => t.id === contract.template);
          const demand = template?.demands.find((d) => d.kind === h.kind);
          const asked = demand && "modules" in demand ? demand.modules : [];
          expect(asked).toContain(h.module);
          if (asked.some((m) => (cap.modules?.[m] ?? 0) > 0)) expect(cap.modules?.[h.module] ?? 0).toBeGreaterThan(0);
        }
      }
    }
    for (const kind of ["fitted", "online", "portsFree", "moduleCooler"]) expect(kinds.has(kind), kind).toBe(true);
  });

  it("stretch: a demand is at or a step beyond what the station meets", () => {
    for (const { cap, contract } of generated) {
      const crew = contract.holds.find((h) => h.kind === "crew");
      if (crew && crew.kind === "crew") expect(crew.atLeast).toBeLessThanOrEqual(Math.max(2, cap.crew) + 3);
    }
  });

  it("pay more for more difficulty, and little for what the station already meets", () => {
    for (const template of CONTRACT_TEMPLATES) {
      // A warm station: one at the 21 °C set point already meets every cold target it could be asked.
      const cap: Capability = { crew: 2, racks: 0, lab: true, downlinkPerOrbit: 4.6, hottest: 24, unlocks: [] };
      const easy = generateContract(template, cap, sponsorsFor(1), () => 0, 1);
      const hard = generateContract(template, cap, sponsorsFor(1), () => 0.99, 1);
      expect(hard.reward.money + hard.reward.publicInterest, template.id).toBeGreaterThan(easy.reward.money + easy.reward.publicInterest);
    }
    // Two crew aboard, two asked for: already met.
    const health = CONTRACT_TEMPLATES.find((t) => t.id === "crew-health");
    if (!health) throw new Error("no crew-health");
    expect(generateContract(health, { crew: 2, racks: 0, lab: false, downlinkPerOrbit: 4.6, hottest: 21, unlocks: [] }, sponsorsFor(1), () => 0, 1).reward.money).toBeLessThanOrEqual(5);
  });

  it("are either commercial, paying more than they fine, or research with a sound experiment", () => {
    for (const { contract } of generated) {
      if (contract.kind === "commercial") {
        // A retainer's fee is a few orbits' pay: less than its minimum term pays (#149).
        expect(contract.retainer ? contract.retainer.perOrbit * contract.orbits : contract.reward.money).toBeGreaterThan(contract.penalty.money);
        expect(contract.experiment).toBeUndefined();
      } else {
        const e = contract.experiment;
        expect(e).toBeDefined();
        expect(e && e.minC < e.maxC && e.minC >= 15 && e.maxC <= 27 && e.rackHours > 0 && e.dataGB > 0).toBe(true);
        expect(contract.reward.publicInterest).toBeGreaterThan(0);
      }
    }
  });

  it("vary their words: at least three brief shapes and two titles from every template", () => {
    for (const template of CONTRACT_TEMPLATES) {
      const mine = generated.filter((g) => g.template.id === template.id).map((g) => g.contract);
      const shapes = new Set(mine.map((k) => k.brief.replace(/\d+/g, "#")));
      expect(shapes.size, template.id).toBeGreaterThanOrEqual(3);
      expect(new Set(mine.map((k) => k.title)).size, template.id).toBeGreaterThanOrEqual(2);
    }
  });

  it("name fictional sponsors of the template's kind, the same cast all campaign", () => {
    expect(sponsorsFor(5)).toEqual(sponsorsFor(5));
    for (const { template, contract } of generated) {
      if (template.trade) expect(contract.sponsor.endsWith(template.trade)).toBe(true);
    }
  });
});

describe("a board of generated contracts", () => {
  const board = (station: Station) => (campaignOf(station)?.board ?? []).map((o) => o.contract);

  it("is the same from the same seed, and different from another", () => {
    expect(board(createCampaign(3))).toEqual(board(createCampaign(3)));
    expect(board(createCampaign(3))).not.toEqual(board(createCampaign(4)));
  });

  it("opens with the starter, and has no two offers from one template", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const first = board(createCampaign(seed));
      expect(first.some((k) => k.starter)).toBe(true);
      const keys = first.map((k) => k.template ?? k.id);
      expect(new Set(keys).size).toBe(keys.length);
      // Later boards too.
      const later = board(advance(createCampaign(seed), BOARD.max * TICKS_PER_ORBIT));
      const laterKeys = later.map((k) => k.template ?? k.id);
      expect(new Set(laterKeys).size).toBe(laterKeys.length);
    }
  });

  it("sizes offers to the station it's drawn for", () => {
    const station = createCampaign(1);
    const cap = capabilityOf(station);
    for (const k of board(advance(station, BOARD.max * TICKS_PER_ORBIT))) {
      for (const h of k.holds) if (h.kind === "crew") expect(h.atLeast).toBeLessThanOrEqual(Math.max(2, cap.crew) + 2);
    }
  });
});
