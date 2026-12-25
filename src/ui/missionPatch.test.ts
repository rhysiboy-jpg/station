// The Mission patch in the panels (#296), apart from the page.
import { describe, expect, it } from "vitest";
import { readyMission } from "../sim";
import { exportName, surprise } from "./missionPatch";

describe("the Mission patch in the panels (#296)", () => {
  it("names an exported file after the mission, in letters and digits", () => {
    const named = (name: string) => exportName({ ...readyMission(1), name }, 12);
    expect(named("Quiet Harbour")).toBe("quiet-harbour-orbit-12.json");
    expect(named("../..\\Kettle: & Sons?")).toBe("kettle-sons-orbit-12.json");
    expect(named("Étoile 9")).toBe("étoile-9-orbit-12.json");
    expect(named("🚀")).toBe("orbitwright-station-orbit-12.json");
    expect(exportName({ ...readyMission(1), name: "Quiet Harbour" }, 12, "png")).toBe("quiet-harbour-orbit-12.png");
  });

  it("Surprise me never gives back the patch showing, even drawing the same number", () => {
    const now = readyMission(Math.floor(0.5 * 2 ** 32));
    const { name: _a, ...next } = surprise(now, () => 0.5);
    const { name: _b, ...before } = now;
    expect(next).not.toEqual(before);
  });
});
