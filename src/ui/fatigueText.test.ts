// Fatigue in words (#236).
import { describe, expect, it } from "vitest";
import { crewLine, exerciseLine } from "./fatigueText";

describe("a crew member's line", () => {
  it("gives their role, whole orbits aboard, and marks Fatigue", () => {
    expect(crewLine({ id: 1, role: "engineer", moduleId: 3, orbits: 42.7, fatigued: true })).toBe("Engineer · 42 orbits aboard · fatigued");
    expect(crewLine({ id: 2, moduleId: 3, orbits: 1.2, fatigued: false })).toBe("Crew member · 1 orbit aboard");
  });
});

describe("exercise kits in the inspector (#254)", () => {
  it("say when there are enough for everyone, and so Fatigue's rate; nothing with none", () => {
    expect(exerciseLine({ kits: 0, keepsFit: 0, crew: 4 })).toBeNull();
    expect(exerciseLine({ kits: 2, keepsFit: 6, crew: 6 })).toBe("Fatigue comes at 0.75×: 2 exercise kits keep all 6 crew fit.");
    expect(exerciseLine({ kits: 1, keepsFit: 3, crew: 5 })).toBe("1 exercise kit keeps 3 of 5 crew fit: Fatigue comes at the full rate until there are enough for everyone.");
  });
});
