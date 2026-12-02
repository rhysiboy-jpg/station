// Saved state read against a description of it (#110): readers that name the
// field they reject, objects read field by field, and older saves' defaults.
import { describe, expect, it } from "vitest";
import { absentAs, amount, checked, list, nullable, oneOf, optional, SaveError, shape, text, wholeNumber, type Reader } from "./schema";
import { createCampaign, loadStation, saveStation } from "./index";

const why = (read: Reader<unknown>, value: unknown, field = "x") => {
  try {
    read(value, field);
    return null;
  } catch (e) {
    if (e instanceof SaveError) return e.message;
    throw e;
  }
};

describe("the schema toolkit", () => {
  it("names the field it rejects, and why", () => {
    expect(why(wholeNumber, 1.5, "campaign.nextJobId")).toBe("Part of the save is broken: campaign.nextJobId isn't a whole number.");
    expect(why(amount, -1)).toBe("Part of the save is broken: x is below zero.");
    expect(why(text, 3)).toBe("Part of the save is broken: x isn't text.");
    expect(why(oneOf("a", "b"), "c")).toBe("Part of the save is broken: x isn't valid.");
    expect(why(checked(wholeNumber, (n) => (n > 9 ? "is too large" : null)), 10)).toBe("Part of the save is broken: x is too large.");
  });

  it("reads an object field by field, with paths into lists, leaving absent optional fields out", () => {
    const point = shape<{ x: number; label?: string; tag: string | null }>({ x: wholeNumber, label: optional(text), tag: nullable(text) });
    expect(point({ x: 1, tag: null }, "p")).toEqual({ x: 1, tag: null });
    expect("label" in point({ x: 1, tag: null }, "p")).toBe(false);
    expect(why(list(point), [{ x: 1, tag: null }, { x: -1, tag: null }], "points")).toBe("Part of the save is broken: points.1.x is below zero.");
    expect(why(point, undefined, "p")).toBe("Part of the save is broken: p is missing.");
  });

  it("gives older saves a field's default when it's absent", () => {
    const counter = absentAs(wholeNumber, () => 1);
    expect(counter(undefined, "n")).toBe(1);
    expect(counter(4, "n")).toBe(4);
  });
});

describe("a campaign read through its schema", () => {
  it("round-trips", () => {
    const s = createCampaign(3);
    expect(loadStation(saveStation(s))).toEqual({ ok: true, station: s });
  });

  it("fills in what an older campaign save lacks", () => {
    const saved = JSON.parse(saveStation(createCampaign(3)));
    for (const field of ["launches", "jobs", "board", "contracts", "arrivals", "outcomes", "decisions", "deliveries", "chapter", "record", "discounts", "standing", "resting", "completed"]) {
      delete saved.station.campaign[field];
    }
    const loaded = loadStation(JSON.stringify(saved));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok || !loaded.station.campaign) throw new Error("not loaded");
    expect(loaded.station.campaign).toMatchObject({ launches: [], jobs: [], board: [], chapter: 1, record: { launchesArrived: 0, installs: 0 }, standing: {}, completed: [] });
  });

  it("refuses a broken field, naming it", () => {
    const saved = JSON.parse(saveStation(createCampaign(3)));
    saved.station.campaign.ledger = [{ orbit: 1, funding: -5, operatingCost: 1, publicInterestChange: 0 }];
    expect(loadStation(JSON.stringify(saved))).toEqual({ ok: false, message: "Part of the save is broken: campaign.ledger.0.funding is below zero." });
  });
});
