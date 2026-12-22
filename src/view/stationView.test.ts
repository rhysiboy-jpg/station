// What the station drawing shows, without a renderer (#225).
import { describe, expect, it } from "vitest";
import { createCampaign } from "../sim";
import { drawGrid, moduleFigure, stationDrawKey } from "./stationView";

describe("a burnt-out module (#225)", () => {
  const s = createCampaign(1);
  const burnt = { ...s, burntOut: [4] };
  const life = burnt.modules.find((m) => m.id === 4);
  if (!life) throw new Error("no module 4");

  it("draws again when a module burns out", () => {
    expect(stationDrawKey(burnt)).not.toBe(stationDrawKey(s));
  });

  it("says BURNT OUT on it, not just OFFLINE", () => {
    expect(moduleFigure(burnt, life, { level: "red", offline: true })).toMatchObject({ figure: "BURNT OUT" });
    expect(moduleFigure(s, life, { level: "red", offline: true })).toMatchObject({ figure: "OFFLINE" });
  });
});

describe("the station's draw key during a warning (#228)", () => {
  const s = createCampaign(1);
  // A warning's reading and its time to offline change every tick; what's drawn (its ring) doesn't.
  const warned = (value: number, ticksToOffline: number) => ({
    4: { level: "red" as const, offline: false, ticksToOffline, warnings: [{ moduleId: 4, condition: "temperature" as const, level: "red" as const, value }] },
  });

  it("stays the same while only the readings behind a warning move", () => {
    expect(stationDrawKey(s, { status: warned(33.1, 40) })).toBe(stationDrawKey(s, { status: warned(33.4, 39) }));
  });

  it("stays the same as a warning comes, goes or worsens: only its ring is drawn (#273)", () => {
    const yellow = { 4: { level: "yellow" as const, offline: false } };
    expect(stationDrawKey(s, { status: warned(33.1, 40) })).toBe(stationDrawKey(s, { status: yellow }));
    expect(stationDrawKey(s, { status: yellow })).toBe(stationDrawKey(s, { status: {} }));
  });

  it("changes when a module goes offline", () => {
    expect(stationDrawKey(s, { status: { 4: { level: "red", offline: true } } })).not.toBe(stationDrawKey(s, { status: { 4: { level: "red", offline: false } } }));
  });
});

describe("the grid (#228)", () => {
  it("is drawn in two strokes, minor lines and major, not one per line", () => {
    const g = drawGrid(1440, 900, 720, 450, 1);
    expect(g.context.instructions.filter((i) => i.action === "stroke")).toHaveLength(2);
  });

  it("strokes nothing it has no lines for", () => {
    // Zoomed in so far that no major line falls on screen.
    const g = drawGrid(40, 40, 20, 20, 4);
    expect(g.context.instructions.every((i) => i.action === "stroke")).toBe(true);
    expect(g.context.instructions.length).toBeLessThanOrEqual(2);
  });
});
