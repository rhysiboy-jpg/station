// Fatigue in words (#236).
import { describe, expect, it } from "vitest";
import { crewLine } from "./fatigueText";

describe("a crew member's line", () => {
  it("gives their role, whole orbits aboard, and marks Fatigue", () => {
    expect(crewLine({ id: 1, role: "engineer", moduleId: 3, orbits: 42.7, fatigued: true })).toBe("Engineer · 42 orbits aboard · fatigued");
    expect(crewLine({ id: 2, moduleId: 3, orbits: 1.2, fatigued: false })).toBe("Crew member · 1 orbit aboard");
  });
});
