// Rush and controversial offers scale every amount of money with their pay, and keep the $5M cap on work the
// station already meets (#222).
import { describe, expect, it } from "vitest";
import { capabilityOf, CONTRACT_TEMPLATES, createCampaign, generateContract, offerNeeds, RUSH, rushContract, sponsorsFor, type Contract } from "./index";
import { randomStream } from "./random";

const station = createCampaign(1);
const cap = { ...capabilityOf(station), publicInterest: 80 };
const cast = sponsorsFor(1);
const near = (a: number, b: number) => Math.abs(a - b) <= 0.5 + 1e-9;

/** Each template's offer on many draws, made both ways: plain, and rushed or controversial. */
function pairs(): { plain: Contract; paid: Contract; share: number }[] {
  const out: { plain: Contract; paid: Contract; share: number }[] = [];
  for (const t of CONTRACT_TEMPLATES.filter((t) => !t.retainer)) {
    for (let seed = 1; seed <= 25; seed++) {
      if (t.controversial) {
        const paid = generateContract(t, cap, cast, randomStream(seed).draw, 1);
        const plain = generateContract({ ...t, controversial: undefined }, cap, cast, randomStream(seed).draw, 1);
        out.push({ plain, paid, share: t.penaltyShare });
      } else {
        const paid = rushContract(t, cap, cast, randomStream(seed).draw, 1);
        const plain = generateContract({ ...t, orbits: RUSH.orbits }, cap, cast, randomStream(seed).draw, 1);
        out.push({ plain, paid, share: t.penaltyShare });
      }
    }
  }
  return out;
}

describe("rush and controversial pay (#222)", () => {
  const made = pairs();

  it("scales the penalty with the pay", () => {
    for (const { paid, share } of made.filter(({ paid }) => paid.kind === "commercial")) {
      expect(near(paid.penalty.money, paid.reward.money * share), `${paid.id}: penalty ${paid.penalty.money} for ${paid.reward.money}`).toBe(true);
    }
  });

  it("scales the leaning bonus and the complication's pay with it", () => {
    const scaled = made.filter(({ plain, paid }) => plain.reward.money > 0 && paid.reward.money > plain.reward.money);
    expect(scaled.some(({ plain }) => (plain.bonus?.money ?? 0) >= 1)).toBe(true);
    for (const { plain, paid } of scaled) {
      const factor = paid.reward.money / plain.reward.money;
      if (plain.bonus && paid.bonus) expect(near(paid.bonus.money, plain.bonus.money * factor), `${paid.id} bonus ${plain.bonus.money} ${paid.bonus.money} ${plain.reward.money} ${paid.reward.money}`).toBe(true);
      if (plain.complication && paid.complication) expect(near(paid.complication.reward.money, plain.complication.reward.money * factor), `${paid.id} complication`).toBe(true);
    }
  });

  it("keeps the $5M cap on work the station already meets", () => {
    const met = made.filter(({ plain }) => plain.reward.money <= 5 && offerNeeds(station, plain).every((n) => n.met) && !plain.experiment && !plain.host);
    expect(met.length).toBeGreaterThan(0);
    for (const { paid } of met) expect(paid.reward.money, paid.id).toBeLessThanOrEqual(5);
  });
});
