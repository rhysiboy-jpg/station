// A new game before it starts (#358): what each step offers, and the words against the numbers they stand for.
import { describe, expect, it } from "vitest";
import page from "../../index.html?raw";
import { CHAPTERS, ORBITS, readyMission } from "../sim";
import { DIFFICULTIES_IN, difficultyEffects, gameChosen, orbitEffects, READY_MADE, started } from "./newGame";

describe("a new game (#358)", () => {
  it("says what each campaign difficulty changes, Hard's one save included", () => {
    expect(DIFFICULTIES_IN.campaign.map((d) => difficultyEffects("campaign", d))).toEqual([
      "You earn more, launches cost less, public interest lasts longer, and you have more time to fix a failing module. After the first lessons, debris never hits, equipment never fails, and no world events happen.",
      "The game as it was designed. Pick this for your first station.",
      "You earn less, launches cost more and come less often, and you have less time to fix a failing module. Damage is more common, and an offline module cuts the power, air and water running through it. You get one save, so you can't go back, and you can't export it until you finish.",
    ]);
  });

  it("offers the Sandbox only the difficulties that change something there", () => {
    expect(DIFFICULTIES_IN.sandbox.map((d) => difficultyEffects("sandbox", d))).toEqual([
      "An offline module doesn't cut the power, heat, air and water running through it.",
      "An offline module cuts the power, heat, air and water running through it. You have less time to fix a failing module.",
    ]);
  });

  it("says as many chapters as the campaign has", () => {
    expect(CHAPTERS).toHaveLength(6);
    expect(page).toContain("build it up over six chapters");
  });

  it("says what each orbit means, on the difficulty chosen", () => {
    expect(orbitEffects("LEO", "standard")).toBe("You pass through Earth's shadow on every orbit, so you'll need batteries. You can launch every 2 orbits.");
    expect(orbitEffects("LEO", "hard")).toContain("every 3 orbits");
    expect(orbitEffects("GEO", "standard")).toBe(
      "Your station is always in sunlight. Launches cost twice as much and come every 8 orbits, but you start with twice the money. Crew tire sooner and radiators shed less heat. There's less debris, and you can win relay contracts.",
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
