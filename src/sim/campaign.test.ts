import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  CAMPAIGN_START,
  campaignOf,
  createCampaign,
  createStation,
  failureOf,
  lifeSupportOf,
  loadStation,
  nextRandom,
  saveStation,
  TICKS_PER_ORBIT,
  type Command,
  type Station,
} from "./index";

const equipmentOf = (station: Station) => station.modules.flatMap((m) => [...m.slots, ...m.hardpoints]).filter((e) => e !== null);

describe("a new campaign", () => {
  it("starts from the starting station", () => {
    const station = createCampaign(1);

    expect(station.modules.map((m) => m.type).sort()).toEqual(["crew-vehicle", "docking-hub", "habitat", "life-support", "truss"]);
    expect(equipmentOf(station).sort()).toEqual(
      ["battery", "oxygen-generator", "radiator", "radiator", "solar-panel", "solar-panel", "water-recycler"].sort(),
    );
  });

  it("has 2 crew, the starting money and its seed", () => {
    const station = createCampaign(42);

    expect(lifeSupportOf(station).crew).toBe(2);
    expect(campaignOf(station)).toMatchObject({ money: CAMPAIGN_START.money, seed: 42 });
  });

  it("has nothing to undo", () => {
    expect(createCampaign(1).history).toEqual([]);
  });

  it("isn't part of the sandbox", () => {
    expect(campaignOf(createStation())).toBeNull();
  });

  it("holds its 2 crew through eclipse for several orbits with no action, without a single warning", () => {
    let station = createCampaign(1);
    for (let quarter = 0; quarter < 4 * 5; quarter++) {
      station = advance(station, TICKS_PER_ORBIT / 4);
      expect(failureOf(station).warnings).toEqual([]);
    }

    expect(station.offline).toEqual([]);
    expect(lifeSupportOf(station).crew).toBe(2);
  });
});

describe("in a campaign", () => {
  const refused: Command[] = [
    { type: "place", module: "lab", position: { x: -1, y: -2 }, rotation: 180 },
    { type: "remove", moduleId: 4 },
    { type: "fit", moduleId: 1, mount: { kind: "slot", index: 0 }, equipment: "battery" },
    { type: "unfit", moduleId: 1, mount: { kind: "slot", index: 0 } },
    { type: "undo" },
    { type: "crew", moduleId: 1, headcount: 1 },
    { type: "difficulty", difficulty: "hard" },
    { type: "challenge", challenge: "shakedown" },
  ];

  it.each(refused.map((c) => [c.type, c] as const))("refuses %s, saying why", (_type, command) => {
    const result = applyCommand(createCampaign(1), command);

    expect(result).toMatchObject({ ok: false, reason: "campaign" });
    expect(result.ok || result.message.length).toBeGreaterThan(10);
  });

  it("still lets crew move between modules", () => {
    const station = createCampaign(1);
    const from = station.modules.find((m) => m.crew > 0)?.id ?? 0;

    expect(applyCommand(station, { type: "move-crew", from, to: 1 }).ok).toBe(true);
  });
});

describe("the campaign's random numbers", () => {
  it("come from the seed, the same every time", () => {
    const a = nextRandom(7);
    const b = nextRandom(7);

    expect(a).toEqual(b);
    expect(a.value).toBeGreaterThanOrEqual(0);
    expect(a.value).toBeLessThan(1);
    expect(nextRandom(a.state).value).not.toBe(a.value);
    expect(nextRandom(8).value).not.toBe(a.value);
  });
});

describe("a campaign save", () => {
  it("is a sandbox station when it comes from before the campaign (version 3)", () => {
    const file = JSON.parse(saveStation(createStation())) as { version: number; station: Record<string, unknown> };
    delete file.station.campaign;
    const loaded = loadStation(JSON.stringify({ ...file, version: 3 }));

    expect(loaded.ok && loaded.station.campaign).toBeNull();
  });

  it("round-trips, generator state included", () => {
    const start = createCampaign(9);
    const campaign = start.campaign as NonNullable<Station["campaign"]>;
    const station = advance({ ...start, campaign: { ...campaign, random: 123456, money: -12.5 } }, 50);
    const loaded = loadStation(saveStation(station));

    expect(loaded.ok && loaded.station).toEqual({ ...station, history: [] });
  });

  it("is rejected when its campaign part is broken", () => {
    const text = saveStation(createCampaign(1)).replace(/"seed": 1/, '"seed": "one"');

    expect(loadStation(text)).toMatchObject({ ok: false });
  });
});

describe("determinism", () => {
  it("gives identical campaigns for the same seed and commands", () => {
    const play = () => {
      const station = createCampaign(5);
      const from = station.modules.find((m) => m.crew > 0)?.id ?? 0;
      const moved = applyCommand(station, { type: "move-crew", from, to: 1 });
      return advance(moved.ok ? moved.station : station, 900);
    };

    expect(play()).toEqual(play());
  });
});
