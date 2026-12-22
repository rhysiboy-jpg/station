// The mission's name and patch as data (#296).
import { describe, expect, it } from "vitest";
import {
  advance,
  createCampaign,
  createStation,
  loadStation,
  MISSION_NAME_MAX,
  PATCH_COLOURS,
  readyMission,
  saveStation,
  tidyMissionName,
  withMission,
  withPatchColour,
  type MissionPatch,
  type Station,
} from "./index";

const mine: MissionPatch = { name: "Kettle & Sons", shape: "shield", symbol: "comet", ground: "teal", symbolColour: "white" };
const reload = (station: Station): Station => {
  const loaded = loadStation(saveStation(station));
  if (!loaded.ok) throw new Error(loaded.message);
  return loaded.station;
};
/** This station's save, with its mission changed by hand. */
const edited = (station: Station, mission: unknown): string => {
  const file = JSON.parse(saveStation(station)) as { station: Record<string, unknown> };
  file.station.mission = mission;
  return JSON.stringify(file);
};

describe("a ready-made mission (#296)", () => {
  it("is always the same for the same number, with a name that fits and three different colours", () => {
    for (let seed = 0; seed < 300; seed++) {
      const m = readyMission(seed);
      expect(m).toEqual(readyMission(seed));
      expect(tidyMissionName(m.name)).toBe(m.name);
      expect(new Set([m.ground, m.symbolColour, m.trim]).size).toBe(3);
    }
  });

  it("comes with every new station and campaign", () => {
    expect(createStation().mission).toEqual(readyMission(0));
    expect(createCampaign(7).mission).toEqual(readyMission(7));
  });
});

describe("a mission's name (#296)", () => {
  it("is tidied: spaces, length, and what a save can't hold", () => {
    expect(tidyMissionName("  Long \n Way\tHome ")).toBe("Long Way Home");
    expect(tidyMissionName("<b>Bold</b>")).toBe("bBold/b");
    expect(tidyMissionName("x".repeat(100))).toHaveLength(MISSION_NAME_MAX);
    // Cut between whole characters, never through one.
    expect(Array.from(tidyMissionName("🚀".repeat(40)))).toEqual(Array.from("🚀".repeat(MISSION_NAME_MAX)));
    expect(tidyMissionName(" <> \u0000")).toBe("");
  });

  it("left blank, stays what it was", () => {
    const station = withMission(createStation(), mine);
    expect(withMission(station, { ...mine, name: "  " }).mission.name).toBe(mine.name);
  });

  it("with markup in it is made safe before it's saved, so the save still loads", () => {
    const station = withMission(createStation(), { ...mine, name: "<img src=x>" });
    expect(reload(station).mission.name).toBe("img src=x");
  });
});

describe("a patch's colours (#296)", () => {
  it("are never used twice: choosing one in use swaps the two", () => {
    expect(withPatchColour({ ...mine, trim: "rust" }, "ground", "white")).toMatchObject({ ground: "white", symbolColour: "teal", trim: "rust" });
    expect(withPatchColour({ ...mine, trim: "rust" }, "trim", "teal")).toMatchObject({ ground: "rust", symbolColour: "white", trim: "teal" });
    // With no trim to swap in, a new trim in a colour already in use changes nothing.
    expect(withPatchColour(mine, "trim", "teal")).toEqual(mine);
    for (const c of Object.keys(PATCH_COLOURS) as MissionPatch["ground"][]) {
      const m = withPatchColour({ ...mine, trim: "rust" }, "symbolColour", c);
      expect(new Set([m.ground, m.symbolColour, m.trim]).size).toBe(3);
    }
  });

  it("can be two: the trim comes off", () => {
    expect(withPatchColour({ ...mine, trim: "rust" }, "trim", undefined)).toEqual(mine);
  });
});

describe("the mission in a save (#296)", () => {
  it("survives saving and loading, with a trim or without", () => {
    for (const m of [mine, { ...mine, trim: "rust" as const }]) {
      expect(reload(withMission(createStation(), m)).mission).toEqual(m);
      expect(reload(withMission(createCampaign(3), m)).mission).toEqual(m);
    }
  });

  it("missing from an older save, is a ready-made one, the same each time it's loaded", () => {
    for (const station of [createStation(), createCampaign(12)]) {
      const old = edited(station, undefined);
      const loaded = loadStation(old);
      expect(loaded).toEqual(loadStation(old));
      expect(loaded.ok && loaded.station.mission).toEqual(station.mission);
    }
  });

  it("broken by hand, is refused", () => {
    for (const wrong of [null, {}, { ...mine, name: "" }, { ...mine, name: "<script>" }, { ...mine, shape: "square" }, { ...mine, symbol: "logo" }, { ...mine, ground: "#fff" }, { ...mine, trim: "teal" }]) {
      expect(loadStation(edited(createStation(), wrong)).ok, JSON.stringify(wrong)).toBe(false);
    }
  });

  it("never affects the simulation", () => {
    const plain = createCampaign(5);
    const after = advance(plain, 1500);
    expect(advance(withMission(plain, mine), 1500)).toEqual({ ...after, mission: mine });
  });
});
