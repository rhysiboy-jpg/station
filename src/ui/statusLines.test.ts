// The station's headline rows (#101), worked out without a page: the status
// panel and the systems strip show the same lines.
import { describe, expect, it } from "vitest";
import { createCampaign, createStation } from "../sim";
import { interestLine, statusLines } from "./statusLines";

describe("the public interest row (#171)", () => {
  it("shows the fade once it's steeper than its base", () => {
    expect(interestLine(30)).toEqual({ text: "30.0 / 100", className: "" });
    expect(interestLine(90)).toEqual({ text: "90.0 / 100 · −2.2 an orbit", className: "" });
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
