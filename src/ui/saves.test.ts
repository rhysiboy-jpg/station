// What the player is told about how their game is being saved (#355), and Hard's rules (#248).
import { describe, expect, it } from "vitest";
import { canExport, createCampaign, createStation, keepsOneSave, type Station } from "../sim";
import { saveWords } from "./saves";

const hard = createCampaign(1, "hard");
const done: Station = { ...hard, campaign: { ...hard.campaign!, complete: { orbits: 1 } as never } };

describe("a Hard campaign's single save (#248)", () => {
  it("can't be exported until the campaign is complete; the sandbox and other campaigns always can", () => {
    expect(keepsOneSave(hard)).toBe(true);
    expect(canExport(hard)).toBe(false);
    expect(canExport(createCampaign(1))).toBe(true);
    // A Hard sandbox keeps no campaign, so it saves and exports as ever.
    const sandboxHard: Station = { ...hard, campaign: null };
    expect(keepsOneSave(sandboxHard)).toBe(false);
    expect(canExport(sandboxHard)).toBe(true);
    expect(keepsOneSave(done)).toBe(true);
    expect(canExport(done)).toBe(true);
  });
});

describe("how the game is being saved, in words (#355)", () => {
  it("says nothing out loud while all is well", () => {
    expect(saveWords("kept", createStation())).toEqual({ line: "Saves itself in this browser.", trouble: "" });
    expect(saveWords("kept", hard)).toEqual({ line: "One save, overwritten as you play.", trouble: "" });
  });

  it("says what's wrong, and what the player can do about it", () => {
    for (const kept of ["no earlier points", "full"] as const) expect(saveWords(kept, createStation()).trouble).toMatch(/[Dd]elet/);
    for (const kept of ["full", "blocked"] as const) {
      expect(saveWords(kept, createStation()).line).toMatch(/^Not being saved/);
      expect(saveWords(kept, createStation()).trouble).toMatch(/[Ee]xport/);
      expect(saveWords(kept, done).trouble).toMatch(/[Ee]xport/);
      // Export is locked in a running Hard campaign, so it isn't offered.
      expect(saveWords(kept, hard).trouble).not.toMatch(/[Ee]xport/);
    }
  });
});
