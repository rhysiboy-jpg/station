// The station's headline rows (#101), worked out without a page: the status
// panel and the systems strip show the same lines.
import { describe, expect, it } from "vitest";
import { advance, createCampaign, createStation, MODULE_TYPES } from "../sim";
import { overlayFor } from "../view/overlays";
import { dataFlowText, interestLine, statusLines } from "./statusLines";

describe("the public interest row (#171)", () => {
  it("shows the fade once it's steeper than its base", () => {
    expect(interestLine(30)).toEqual({ text: "30.0", fade: "of 100", className: "" });
    expect(interestLine(90)).toEqual({ text: "90.0", fade: "of 100 · −2.2 an orbit", className: "" });
    expect(interestLine(10).className).toBe("warn");
  });
});

describe("status lines", () => {
  it("say each headline with its colour", () => {
    const lines = statusLines(createCampaign(1));
    expect(lines["orbit-label"]).toEqual({ text: "Orbit 1" });
    expect(lines["crew-total"]?.text).toMatch(/^2 \/ \d+ beds$/);
    expect(lines["power-balance"]?.className).toMatch(/^(good|warn|bad)$/);
    expect(lines["heat-worst"]).toEqual({ text: "21.0 °C", className: "good" });
    expect(lines["food"]?.text).toMatch(/orbits?$/);
    expect(lines["water-left"]?.text).toMatch(/kg aboard$/);
  });

  it("have no campaign supplies in the sandbox", () => {
    const lines = statusLines(createStation());
    expect(lines["food"]).toBeUndefined();
    expect(lines["water-total"]?.text).toBe("no tanks");
  });

  it("are worked out once per station value", () => {
    const s = createCampaign(1);
    expect(statusLines(s)).toBe(statusLines(s));
  });
});

describe("the data row (#229)", () => {
  it("shows GB/h made and GB/h being sent, not GB/h plus stored GB", () => {
    const s = createStation();
    const lines = statusLines({ ...s, data: {} });
    expect(lines["data-flow"]?.text).toMatch(/GB\/h$/);
    const report = { produced: 0, downlink: 3, sending: 0.5 };
    expect(dataFlowText(report)).toBe("0.0 / 0.5 GB/h");
  });
});

describe("the air row with smoke in it (#225)", () => {
  it("turns red and names the smoke, as the overlay does", () => {
    const s = advance(createCampaign(1), 1);
    const hab = s.modules.find((m) => m.type === "habitat");
    const air = hab && s.air[hab.id];
    if (!hab || !air) throw new Error("no habitat air");
    // Smoke at twice its red line, in mg per litre: kg = level × volume / 1000.
    const smoky = { ...s, air: { ...s.air, [hab.id]: { ...air, smoke: (2 * MODULE_TYPES.habitat.volume) / 1000 } } };
    expect(statusLines(smoky)["air-worst"]).toMatchObject({ text: expect.stringMatching(/^Smoke 2\.00 · /), className: "bad" });
    expect(overlayFor("air", smoky).modules[hab.id]?.figure).toBe("Smoke 2.00");
  });
});

describe("the water row (#225)", () => {
  it("goes red with nothing left, measured or not", () => {
    const s = createCampaign(1);
    const c = s.campaign as NonNullable<typeof s.campaign>;
    const dry = { ...s, water: Object.fromEntries(s.modules.map((m) => [m.id, 0])), campaign: { ...c, cargo: { ...c.cargo, water: 0 } } };
    expect(statusLines(dry)["water-left"]).toEqual({ text: "none left", className: "bad" });
    const measured = { ...dry, campaign: { ...dry.campaign, waterUsedLastOrbit: 5 } };
    expect(statusLines(measured)["water-left"]).toEqual({ text: "none left", className: "bad" });
  });
});
