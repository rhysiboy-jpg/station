// Partner unlocks (#241, rule R24): a Favoured bloc halves one chapter 6
// unlock's price and opens its exclusive piece of equipment.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  blocOf,
  createCampaign,
  EQUIPMENT_TYPES,
  mountKey,
  startWear,
  STORY_SPONSORS,
  TICKS_PER_ORBIT,
  UNLOCKS,
  type BlocId,
  type Station,
} from "./index";
import { unlockReports } from "./unlocks";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;

/** Chapter 6 with plenty of money, and this bloc at Favoured if named. */
function chapter6(favoured?: BlocId): Station {
  const s = createCampaign(1);
  const c = { ...campaign(s), chapter: 6, money: 500 };
  const sponsor = favoured ? Object.keys(STORY_SPONSORS).find((n) => blocOf(c, n) === favoured) : undefined;
  if (favoured && !sponsor) throw new Error("no story sponsor in that bloc");
  return { ...s, campaign: { ...c, standing: sponsor ? { [sponsor]: 2 } : {} } };
}

const develop = (s: Station, unlock: keyof typeof UNLOCKS) => applyCommand(s, { type: "develop", unlock });
const report = (s: Station, id: keyof typeof UNLOCKS) => unlockReports(s).find((u) => u.id === id);

describe("Partner unlocks (#241)", () => {
  it("keep each exclusive locked until its bloc is Favoured, saying what opens it", () => {
    const s = chapter6();
    expect(report(s, "closed-loop-recycler")?.status).toBe("locked");
    const r = develop(s, "closed-loop-recycler");
    expect(r).toMatchObject({ ok: false, reason: "locked" });
    expect(!r.ok && r.message).toMatch(/Aster Accord.*Favoured/);
    expect(report(chapter6("aster"), "closed-loop-recycler")?.status).toBe("available");
    expect(report(chapter6("aster"), "hardened-life-support")?.status).toBe("locked");
    expect(report(chapter6("talon"), "hardened-life-support")?.status).toBe("available");
  });

  it("halve the discounted unlock's price while its bloc is Favoured", () => {
    const paid = (s: Station, id: keyof typeof UNLOCKS) => {
      const r = develop(s, id);
      if (!r.ok) throw new Error(r.message);
      return campaign(s).money - campaign(r.station).money;
    };
    expect(paid(chapter6(), "greenhouse")).toBeCloseTo(UNLOCKS.greenhouse.price, 6);
    expect(paid(chapter6("aster"), "greenhouse")).toBeCloseTo(UNLOCKS.greenhouse.price / 2, 6);
    expect(paid(chapter6("talon"), "greenhouse")).toBeCloseTo(UNLOCKS.greenhouse.price, 6);
    expect(paid(chapter6("talon"), "workshop")).toBeCloseTo(UNLOCKS.workshop.price / 2, 6);
    expect(report(chapter6("aster"), "greenhouse")).toMatchObject({ partner: "aster", partnerDiscount: UNLOCKS.greenhouse.price / 2 });
  });

  it("give nothing back when Favoured comes after paying, and keep an exclusive developed once Favoured is lost", () => {
    const r = develop(chapter6("aster"), "closed-loop-recycler");
    if (!r.ok) throw new Error(r.message);
    const developed = advance(r.station, UNLOCKS["closed-loop-recycler"].orbits * TICKS_PER_ORBIT + 1);
    const lost = { ...developed, campaign: { ...campaign(developed), standing: {} } };
    expect(report(lost, "closed-loop-recycler")?.status).toBe("developed");
    const early = develop(chapter6(), "greenhouse");
    if (!early.ok) throw new Error(early.message);
    const later = chapter6("aster");
    const favouredAfter = { ...early.station, campaign: { ...campaign(early.station), standing: campaign(later).standing } };
    expect(campaign(advance(favouredAfter, 1)).money).toBeCloseTo(campaign(early.station).money, 0);
  });

  it("make exclusives better pieces: 98% recovery, and wear at half", () => {
    expect(EQUIPMENT_TYPES["closed-loop-recycler"].recovery).toBeGreaterThan(EQUIPMENT_TYPES["water-recycler"].recovery);
    // The hardened piece in place of the standard oxygen generator wears half as fast.
    const s = startWear(createCampaign(1));
    const ls = s.modules.find((m) => m.slots.includes("oxygen-generator"));
    if (!ls) throw new Error("no oxygen generator");
    const index = ls.slots.indexOf("oxygen-generator");
    const key = mountKey(ls.id, { kind: "slot", index });
    const hardened = { ...s, modules: s.modules.map((m) => (m === ls ? { ...m, slots: m.slots.map((e, i) => (i === index ? ("hardened-life-support" as const) : e)) } : m)) };
    const wore = (x: Station) => (advance(x, TICKS_PER_ORBIT).wear[key] ?? 0) - (x.wear[key] ?? 0);
    expect(wore(hardened)).toBeCloseTo(wore(s) * 0.5, 6);
  });
});
