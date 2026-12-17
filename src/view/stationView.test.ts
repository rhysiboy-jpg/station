// What the station drawing shows, without a renderer (#225).
import { describe, expect, it } from "vitest";
import { createCampaign } from "../sim";
import { moduleFigure, stationDrawKey } from "./stationView";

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
