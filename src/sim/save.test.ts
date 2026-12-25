import { describe, expect, it } from "vitest";
import { UNREADABLE } from "./save";
import {
  advance,
  breakthroughContract,
  connectionsOf,
  portsOf,
  applyCommand,
  createCampaign,
  createStation,
  loadStation,
  sponsorName,
  sponsorsFor,
  SAVE_VERSION,
  saveStation,
  type Command,
  type CommandResult,
  type EquipmentTypeId,
  type Sponsor,
  type Station,
} from "./index";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);
const slot = (moduleId: number, index: number, equipment: EquipmentTypeId): Command => ({
  type: "fit",
  moduleId,
  mount: { kind: "slot", index },
  equipment,
});

/** A station exercising every system, part-way through its third orbit. Built once: stations never mutate. */
let busy: Station | undefined;
function busyStation(): Station {
  busy ??= buildBusyStation();
  return busy;
}

function buildBusyStation(): Station {
  const built = run(
    createStation(),
    { type: "place", module: "truss", position: { x: 1, y: 0 }, rotation: 90 },
    { type: "fit", moduleId: 2, mount: { kind: "hardpoint", index: 0 }, equipment: "solar-panel" },
    { type: "fit", moduleId: 2, mount: { kind: "hardpoint", index: 3 }, equipment: "antenna" },
    slot(1, 0, "battery"),
    { type: "place", module: "habitat", position: { x: 0, y: 1 }, rotation: 0 },
    slot(3, 0, "data-storage"),
    { type: "place", module: "life-support", position: { x: 0, y: 4 }, rotation: 0 },
    slot(4, 0, "oxygen-generator"),
    slot(4, 1, "water-recycler"),
    { type: "place", module: "lab", position: { x: -1, y: -2 }, rotation: 180 },
    slot(5, 0, "lab-rack"),
    slot(5, 1, "lab-rack"),
    { type: "crew", moduleId: 3, headcount: 2 },
    { type: "crew", moduleId: 5, headcount: 1 },
    { type: "difficulty", difficulty: "hard" },
  );
  return advance(built, 2700);
}

const load = (text: string) => {
  const result = loadStation(text);
  if (!result.ok) throw new Error(`load failed: ${result.message}`);
  return result.station;
};

describe("saving and loading", () => {
  it("round-trips every part of a station's state, except undo history", () => {
    const station = busyStation();
    const loaded = load(saveStation(station));

    expect(loaded).toEqual({ ...station, history: [] });
  });

  it("saves every field a station has, so new systems can't be left out", () => {
    const saved = JSON.parse(saveStation(createStation())) as { station: Record<string, unknown> };
    const fields = Object.keys(createStation()).filter((key) => key !== "history");

    expect(Object.keys(saved.station).sort()).toEqual(fields.sort());
  });

  it("plays on exactly as the original would", () => {
    const station = busyStation();

    expect(advance(load(saveStation(station)), 500)).toEqual({ ...advance(station, 500), history: [] });
  });

  it("is versioned JSON a person can read", () => {
    const saved = JSON.parse(saveStation(createStation())) as { game: string; version: number };

    expect(saved.game).toBe("orbitwright");
    expect(saved.version).toBe(SAVE_VERSION);
  });
});

/** The busy station as a file from before ports were in line (#351): its life support module is under the habitat's other corner. */
function olderFile(): { game: string; version: number; station: Record<string, unknown> } {
  const file = JSON.parse(saveStation(busyStation())) as ReturnType<typeof olderFile>;
  const modules = file.station.modules as { type: string; position: { x: number } }[];
  for (const m of modules) if (m.type === "life-support") m.position.x = 1;
  return { ...file, version: 4 };
}

describe("version 4 saves, from before wide modules' ports were in line (#351)", () => {
  const loaded = (): Station => {
    const result = loadStation(JSON.stringify(olderFile()));
    if (!result.ok) throw new Error(result.message);
    return result.station;
  };

  it("load with every wide module's ports where they were, so nothing comes apart", () => {
    const station = loaded();
    expect(station.modules.filter((m) => m.formerPorts).map((m) => m.type)).toEqual(["habitat", "lab"]);
    expect(connectionsOf(station)).toHaveLength(4);
  });

  it("keep them when saved again", () => {
    const station = { ...loaded(), history: [] };
    expect(loadStation(saveStation(station))).toEqual({ ok: true, station });
  });

  it("take new modules with their ports in line", () => {
    const station = run(loaded(), { type: "place", module: "habitat", position: { x: 1, y: 6 }, rotation: 0 });
    const added = station.modules.at(-1)!;
    expect(added.formerPorts).toBeUndefined();
    expect(portsOf(added).map((p) => p.x)).toEqual([1, 1]);
  });

  it("is refused when a newer file says its modules join where their ports don't", () => {
    expect(loadStation(JSON.stringify({ ...olderFile(), version: SAVE_VERSION })).ok).toBe(false);
  });
});

describe("older saves", () => {
  it("load version 1 files, from before challenges, in free play", () => {
    const v2 = olderFile();
    delete v2.station.challenge;
    const result = loadStation(JSON.stringify({ ...v2, version: 1 }));

    expect(result.ok && result.station.challenge).toBeNull();
    expect(result.ok && result.station.tick).toBe(busyStation().tick);
  });
});

describe("version 2 saves", () => {
  it("load with no record of shedding, which settles within a tick", () => {
    const v3 = olderFile();
    delete v3.station.powerLoadsRunning;
    v3.station.powerRunningUpTo = { 1: 4 };
    const result = loadStation(JSON.stringify({ ...v3, version: 2 }));

    expect(result.ok && result.station.powerLoadsRunning).toEqual({});
  });
});

describe("loading a bad file", () => {
  const good = () => JSON.parse(saveStation(busyStation())) as { game: string; version: number; station: Record<string, unknown> };
  const rejects = (file: unknown, message: RegExp) => {
    const result = loadStation(typeof file === "string" ? file : JSON.stringify(file));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(message);
  };

  it("rejects something that isn't JSON", () => rejects("not a save {", /isn't a station file/i));

  it("rejects another game's file", () => rejects({ ...good(), game: "something-else" }, /isn't a station file/i));

  it("rejects a file from a newer version", () => rejects({ ...good(), version: SAVE_VERSION + 1 }, /newer version/i));

  it("rejects missing or broken fields", () => {
    const file = good();
    delete file.station.temperature;
    rejects(file, /temperature/);
    rejects({ ...good(), station: { ...good().station, tick: -5 } }, /tick/);
    rejects({ ...good(), station: { ...good().station, downlinked: "lots" } }, /downlinked/);
  });

  it("rejects unknown module and equipment types", () => {
    const file = good();
    (file.station.modules as { type: string }[])[1] = { ...(file.station.modules as object[])[1], type: "warp-core" } as never;
    rejects(file, /module type/i);
    const file2 = good();
    ((file2.station.modules as { slots: unknown[] }[])[0] as { slots: unknown[] }).slots = ["flux-capacitor"];
    rejects(file2, /equipment/i);
  });

  it("rejects equipment in the wrong kind of mount", () => {
    const file = good();
    ((file.station.modules as { slots: unknown[] }[])[0] as { slots: unknown[] }).slots = ["solar-panel"];
    rejects(file, /goes on a hardpoint/i);
  });

  it("rejects a layout the game wouldn't allow", () => {
    const overlapping = good();
    const modules = overlapping.station.modules as { position: { x: number; y: number } }[];
    (modules[2] as { position: { x: number; y: number } }).position = { x: 0, y: 0 };
    rejects(overlapping, /overlap|connected/i);

    const floating = good();
    ((floating.station.modules as { position: { x: number; y: number } }[])[4] as { position: object }).position = { x: 40, y: 40 };
    rejects(floating, /connected/i);
  });

  it("rejects more crew than beds", () => {
    const file = good();
    ((file.station.modules as { crew: number }[])[4] as { crew: number }).crew = 9;
    rejects(file, /beds/i);
  });
});

// Saves can't inject markup (#189): text from a save is shown in the panels.
describe("a save's text", () => {
  const campaignSave = () => JSON.parse(saveStation(createCampaign(1))) as { station: { campaign: Record<string, unknown> } };

  it("is refused if it holds markup", () => {
    const file = campaignSave();
    file.station.campaign.news = [{ tick: 0, text: '<img src=x onerror="alert(1)">', change: 0 }];
    expect(loadStation(JSON.stringify(file))).toMatchObject({ ok: false, message: expect.stringMatching(/holds markup/) });
  });

  it("is refused if a name in it holds markup", () => {
    const file = campaignSave();
    file.station.campaign.standing = { "<b>Bold</b>": 1 };
    expect(loadStation(JSON.stringify(file))).toMatchObject({ ok: false, message: expect.stringMatching(/holds markup/) });
  });

  it("is refused if it names a sponsor the game doesn't know; ones it does are kept", () => {
    const unknown = campaignSave();
    unknown.station.campaign.standing = { "Nobody Industries": 1 };
    expect(loadStation(JSON.stringify(unknown))).toMatchObject({ ok: false, message: expect.stringMatching(/sponsor the game doesn't know/) });
    const cast = sponsorsFor(1).find((s) => s.kind !== "company") as Sponsor;
    const known = campaignSave();
    known.station.campaign.standing = { [sponsorName(cast)]: 1, "Halden Biomedical": 2 };
    const r = loadStation(JSON.stringify(known));
    expect(r.ok).toBe(true);
  });
});

// Saves the game wrote load again, and broken values are refused (#212).
describe("a chapter 5 save", () => {
  it("keeps the hot steps' heat, on the board and running", () => {
    const s = createCampaign(1);
    const hot = breakthroughContract(1, "aster", 2);
    expect(hot.experiment?.heatKw).toBeGreaterThan(0);
    const running = { id: 1, contract: hot, acceptedTick: 0, downlinkedAtStart: 0, lapses: hot.holds.map(() => 0) };
    const station: Station = { ...s, campaign: { ...(s.campaign as NonNullable<Station["campaign"]>), board: [{ offerId: 9, contract: hot }], contracts: [running] } };
    const loaded = loadStation(saveStation(station));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(loaded.station.campaign?.board[0]?.contract.experiment?.heatKw).toBe(hot.experiment?.heatKw);
    expect(loaded.station.campaign?.contracts[0]?.contract.experiment?.heatKw).toBe(hot.experiment?.heatKw);
  });
});

describe("a save's yes/no fields and text (#212)", () => {
  const campaignSave = () => JSON.parse(saveStation(createCampaign(1))) as { station: { campaign: Record<string, unknown>; challenge: unknown } };

  it("refuses a yes/no field that holds something else", () => {
    const file = campaignSave();
    file.station.campaign.roles = { scientists: 1, chosen: "yes" };
    expect(loadStation(JSON.stringify(file))).toMatchObject({ ok: false, message: expect.stringMatching(/roles\.chosen/) });
    const flagged = campaignSave();
    const board = flagged.station.campaign.board as { contract: Record<string, unknown> }[];
    (board[0] as { contract: Record<string, unknown> }).contract.rush = 1;
    expect(loadStation(JSON.stringify(flagged))).toMatchObject({ ok: false, message: expect.stringMatching(/rush isn't yes or no/) });
  });

  it("refuses markup in a Complication's text or a challenge's reason", () => {
    const file = campaignSave();
    const board = file.station.campaign.board as { contract: Record<string, unknown> }[];
    (board[0] as { contract: Record<string, unknown> }).contract.complication = { kind: "extension", at: 0.5, text: "<b>late</b>", orbits: 1, reward: { money: 1, publicInterest: 0 } };
    expect(loadStation(JSON.stringify(file))).toMatchObject({ ok: false, message: expect.stringMatching(/holds markup/) });
    const sandbox = JSON.parse(saveStation(run(createStation(), { type: "challenge", challenge: "shakedown" }))) as { station: { challenge: Record<string, unknown> } };
    sandbox.station.challenge.outcome = "failed";
    sandbox.station.challenge.failedBecause = "<img src=x>";
    expect(loadStation(JSON.stringify(sandbox))).toMatchObject({ ok: false, message: expect.stringMatching(/holds markup/) });
  });
});

describe("a save from before generated sponsors were renamed (#222)", () => {
  it("loads, with its generated sponsors' names as they are now and the story's kept", async () => {
    const { readFileSync } = await import("node:fs");
    const json = readFileSync("bench/fixtures/chapter5.json", "utf8");
    expect(json).toContain('"Halden Telecom"');
    const loaded = loadStation(json);
    if (!loaded.ok) throw new Error(loaded.message);
    const names = JSON.stringify(loaded.station.campaign);
    expect(names).toContain('"Ashby Telecom"');
    expect(names).toContain('"Ravensworth Institute of Technology"');
    expect(names).not.toContain('"Halden Telecom"');
    expect(names).toContain('"Halden Biomedical"');
  });
});

describe("a save broken in any one place", () => {
  /** Every field in a save, by path; one of each kind, so a hundred news items count once. */
  function fieldsOf(value: unknown, path: string[] = [], seen = new Set<string>()): string[][] {
    const kind = path.map((k) => (/^\d+$/.test(k) ? "#" : k)).join(".");
    if (seen.has(kind)) return [];
    seen.add(kind);
    const inside = typeof value === "object" && value !== null ? Object.entries(value).flatMap(([k, v]) => fieldsOf(v, [...path, k], seen)) : [];
    return path.length > 0 ? [path, ...inside] : inside;
  }

  it("is refused with a message about what's wrong, or loads, but never crashes the loader", async () => {
    const { readFileSync } = await import("node:fs");
    const saved = readFileSync("bench/fixtures/chapter5.json", "utf8");
    const broken: [string, (parent: Record<string, unknown>, name: string) => void][] = [
      ["missing", (parent, name) => delete parent[name]],
      ["empty", (parent, name) => (parent[name] = {})],
      // A name every JavaScript object has: it must not pass for one of the game's.
      ["toString", (parent, name) => (parent[name] = "toString")],
    ];
    const unclear: string[] = [];
    for (const path of fieldsOf(JSON.parse(saved))) {
      for (const [how, breakIt] of broken) {
        const file = JSON.parse(saved) as Record<string, unknown>;
        const parent = path.slice(0, -1).reduce((at, k) => at[k] as Record<string, unknown>, file);
        breakIt(parent, path.at(-1) as string);
        const result = loadStation(JSON.stringify(file));
        if (!result.ok && result.message === UNREADABLE) unclear.push(`${path.join(".")} ${how}`);
      }
    }
    expect(unclear).toEqual([]);
  });

  it("is refused if it names a difficulty, equipment, module, bloc or hold the game doesn't have", async () => {
    const { readFileSync } = await import("node:fs");
    const saved = readFileSync("bench/fixtures/chapter5.json", "utf8");
    const campaign = "station.campaign.";
    for (const path of [
      "station.difficulty",
      "station.modules.0.type",
      "station.modules.0.slots.0",
      `${campaign}jobs.0.equipment`,
      `${campaign}board.0.contract.sponsor`,
      `${campaign}board.0.contract.holds.0.kind`,
      `${campaign}board.4.contract.breakthrough.bloc`,
      `${campaign}programmesEnded.0`,
    ]) {
      const file = JSON.parse(saved) as Record<string, unknown>;
      const names = path.split(".");
      const parent = names.slice(0, -1).reduce((at, k) => at[k] as Record<string, unknown>, file);
      expect(typeof parent[names.at(-1) as string], path).toBe("string");
      parent[names.at(-1) as string] = "toString";
      expect(loadStation(JSON.stringify(file)).ok, path).toBe(false);
    }
  });
});
