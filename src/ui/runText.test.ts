import { describe, expect, it } from "vitest";
import { runWarningFor } from "./runText";

describe("the planner's self-sufficient run warning (#242)", () => {
  it("says the run goes back to zero, with the orbits it would lose", () => {
    expect(runWarningFor(12.6, 30)).toBe("This launch carries supplies: when it lifts off, the self-sufficient run goes back to zero (12 of 30 orbits so far). Crew, modules and equipment alone don't.");
  });

  it("before the run begins, says supplies will reset it once it has", () => {
    expect(runWarningFor(undefined, 30)).toMatch(/once the self-sufficient run has begun/);
  });
});
