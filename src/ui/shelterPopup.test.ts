// The debris crossing's countdown and shelter prompt (#160), worked out
// without a page: the countdown runs from the forecast to the last pass; the
// prompt shows from a pass's warning until crew shelter or the pass ends.
import { describe, expect, it } from "vitest";
import { advance, applyCommand, CHAPTERS, createCampaign, TICKS_PER_ORBIT, type Station } from "../sim";
import { stepChapters } from "../sim/chapters";
import { crossingLine, statusLines } from "./statusLines";
import { shelterPrompt } from "./shelterPopup";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;

/** Chapter 3 opened, east forward, the crossing brought to an orbit away. */
function nearCrossing(): Station {
  const s = createCampaign(1);
  const finishing: Station = { ...s, campaign: { ...campaign(s), chapter: 2, milestonesMet: CHAPTERS[1]?.milestones.map((_, i) => i) ?? [] } };
  const r = applyCommand(stepChapters(finishing), { type: "set-attitude", attitude: "east" });
  if (!r.ok) throw new Error(r.message);
  const x = campaign(r.station).crossing;
  if (!x) throw new Error("no crossing");
  return { ...r.station, campaign: { ...campaign(r.station), crossing: { ...x, at: r.station.tick + TICKS_PER_ORBIT } } };
}

describe("the crossing countdown", () => {
  it("counts orbits to go, then each pass, warning as it nears", () => {
    expect(statusLines(createCampaign(1))["crossing"]).toBeUndefined();
    const near = nearCrossing();
    expect(statusLines(near)["crossing"]).toEqual({ text: "in 1.0 orbits", className: "warn" });
    expect(crossingLine({ phase: "coming", pass: 1, passes: 3, ticks: 20 * TICKS_PER_ORBIT, sheltered: 0, canShelter: false })).toEqual({ text: "in 20.0 orbits", className: "" });
    expect(crossingLine({ phase: "warning", pass: 2, passes: 3, ticks: 150, sheltered: 2, canShelter: false }).text).toBe("pass 2 of 3 in 0.13 orbits · crew sheltering");
    expect(crossingLine({ phase: "pass", pass: 3, passes: 3, ticks: 100, sheltered: 0, canShelter: true })).toEqual({ text: "pass 3 of 3 under way", className: "bad" });
  });
});

describe("the shelter prompt", () => {
  it("shows from a pass's warning, saying what sheltering costs", () => {
    const near = nearCrossing();
    expect(shelterPrompt(near)).toBeNull();
    const warned = advance(near, TICKS_PER_ORBIT * 0.8);
    const prompt = shelterPrompt(warned);
    expect(prompt).toMatchObject({ pass: 1, title: "Debris crossing: pass 1 of 3" });
    expect(prompt?.text).toMatch(/^Pass 1 of 3 begins in \d+s at 1×/);
    expect(prompt?.text).toMatch(/do no jobs/);
  });

  it("goes once the crew shelter", () => {
    const warned = advance(nearCrossing(), TICKS_PER_ORBIT * 0.8);
    const r = applyCommand(warned, { type: "shelter" });
    if (!r.ok) throw new Error(r.message);
    expect(shelterPrompt(r.station)).toBeNull();
  });
});
