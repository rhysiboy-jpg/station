import { describe, expect, it } from "vitest";
import { UNLOCKS, type UnlockReport } from "../sim";
import { money } from "./contractCards";
import { costText, listed, lockedText } from "./developmentText";

const report = (id: keyof typeof UNLOCKS, extra: Partial<UnlockReport>): UnlockReport => ({
  ...UNLOCKS[id],
  id,
  status: "available",
  readyAt: null,
  discount: 0,
  partnerDiscount: 0,
  ...extra,
});

describe("an unlock in the Development window (#241)", () => {
  it("lists a locked Partner exclusive from its chapter, saying what opens it", () => {
    const u = report("closed-loop-recycler", { status: "locked" });
    expect(listed(u, 6)).toBe(true);
    // The chapter before, it shows as the next chapter's.
    expect(listed(u, 5)).toBe(true);
    expect(lockedText(u, 5)).toBe("chapter 6");
    expect(listed(u, 4)).toBe(false);
    expect(lockedText(u, 6)).toBe("needs the Aster Accord at Favoured");
    expect(lockedText(report("greenhouse", { status: "locked" }), 5)).toBe("chapter 6");
  });

  it("shows a Favoured partner's half price, and money won off on top", () => {
    const half = UNLOCKS.greenhouse.price / 2;
    expect(costText(report("greenhouse", { partner: "aster", partnerDiscount: half }))).toBe(`${money(half)} (half price: the Aster Accord is Favoured), 5 orbits`);
    expect(costText(report("greenhouse", { partner: "aster", partnerDiscount: half, discount: 5 }))).toBe(`${money(half - 5)} (half price: the Aster Accord is Favoured; ${money(5)} off, won from a contract), 5 orbits`);
    expect(costText(report("greenhouse", {}))).toBe(`${money(UNLOCKS.greenhouse.price)}, 5 orbits`);
  });
});

describe("Free play's unlocks (#254)", () => {
  it("are listed only once they're open, never as a preview", () => {
    const kit = { freePlay: true, chapter: 6, status: "locked" } as unknown as Parameters<typeof listed>[0];
    expect(listed(kit, 6)).toBe(false);
    expect(listed({ ...kit, status: "available" }, 6)).toBe(true);
  });
});
