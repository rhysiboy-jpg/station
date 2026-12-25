// A new game before it starts (#358): what each step offers, and the words against the numbers they stand for.
import { describe, expect, it } from "vitest";
import { DIFFICULTIES, ORBITS, readyMission } from "../sim";
import { DIFFICULTIES_IN, difficultyEffects, gameChosen, orbitEffects, READY_MADE, started } from "./newGame";

describe("a new game (#358)", () => {
  it("writes out what each campaign difficulty changes, Hard's one save included", () => {
    expect(DIFFICULTIES_IN.campaign.map((d) => difficultyEffects("campaign", d))).toEqual([
      [
        "More funding, cheaper launches",
        "Public interest fades slower",
        "Longer warnings before trouble",
        "No debris strikes or failures after the first lessons",
        "No troubling world events",
      ],
      ["The campaign as designed", "Best for a first game"],
      [
        "Less funding, dearer and rarer launches",
        "Shorter warnings before trouble",
        "More debris, failures and bursts",
        "Offline modules cut their networks",
        "One save: no going back, and no Export until the end",
      ],
    ]);
  });

  it("offers the Sandbox only the difficulties that change something there", () => {
    expect(DIFFICULTIES_IN.sandbox.map((d) => [DIFFICULTIES[d].name, ...difficultyEffects("sandbox", d)])).toEqual([
      ["Standard", "Offline modules still pass power, heat, air and water through"],
      ["Hard", "Offline modules cut their networks", "Shorter warnings before trouble"],
    ]);
  });

  it("says what each orbit means, on the difficulty chosen", () => {
    expect(orbitEffects("LEO", "standard")).toBe("Launches every 2 orbits, and an eclipse every orbit.");
    expect(orbitEffects("LEO", "hard")).toBe("Launches every 3 orbits, and an eclipse every orbit.");
    expect(orbitEffects("GEO", "standard")).toBe(
      "Always in sunlight. Launches cost twice as much, every 8 orbits, with twice the money to start. Less debris, and relay contracts; but crew tire faster and radiators do less.",
    );
    expect(orbitEffects("GEO", "hard")).toContain("every 12 orbits");
    // What those words say without a number.
    const { GEO } = ORBITS;
    expect([GEO.dayFraction, GEO.relays]).toEqual([1, true]);
    expect(GEO.debris).toBeLessThan(1);
    expect(GEO.fatigue).toBeGreaterThan(1);
    expect(GEO.radiators).toBeLessThan(1);
  });

  it("starts what was chosen, under its own name and patch", () => {
    const mission = readyMission(7);
    const campaign = started({ ...READY_MADE, difficulty: { campaign: "hard", sandbox: "standard" }, orbit: "GEO" }, mission, 5);
    expect(campaign).toMatchObject({ difficulty: "hard", orbit: "GEO", mission });
    expect(campaign.campaign?.seed).toBe(5);

    // The Sandbox takes its own difficulty, and none of the campaign's choices.
    const sandbox = started({ mode: "sandbox", difficulty: { campaign: "easy", sandbox: "hard" }, orbit: "GEO" }, mission, 5);
    expect(sandbox).toMatchObject({ campaign: null, difficulty: "hard", orbit: "LEO", mission });
  });

  it("sums up what was chosen", () => {
    expect(gameChosen(READY_MADE)).toBe("Campaign · Standard · Low Earth orbit");
    expect(gameChosen({ mode: "campaign", difficulty: { campaign: "hard", sandbox: "standard" }, orbit: "GEO" })).toBe("Campaign · Hard · Geostationary orbit");
    expect(gameChosen({ mode: "sandbox", difficulty: { campaign: "easy", sandbox: "standard" }, orbit: "GEO" })).toBe("Sandbox · Standard");
  });
});
