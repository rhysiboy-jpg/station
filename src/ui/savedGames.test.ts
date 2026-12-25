// Saved games in the browser's storage (#355), with storage stood in for by a map that can be full, blocked, or
// stopped half way as if the page had closed.
import { afterEach, describe, expect, it } from "vitest";
import { advance, createCampaign, createStation, saveStation, TICKS_PER_ORBIT, withMission, type Station } from "../sim";
import { bringInFormerGames, deleteGame, earlierPoints, keepGame, latestRunning, openGame, renameGame, savedGames, type EarlierPoint } from "./savedGames";

/** A browser's storage. `room` is how many characters it holds, keys included; `changes` how many more it takes before the page is gone. */
function browser(kept: Record<string, string> = {}, limits: { room?: number; changes?: number; blocked?: boolean } = {}) {
  const store = new Map(Object.entries(kept));
  const live = { room: Infinity, changes: Infinity, blocked: false, ...limits };
  const refuse = (name: string): never => {
    throw Object.assign(new Error(name), { name });
  };
  const change = (make: () => void) => {
    if (live.blocked) refuse("SecurityError");
    if (live.changes-- > 0) make();
  };
  (globalThis as { localStorage?: unknown }).localStorage = {
    get length() {
      return live.blocked ? refuse("SecurityError") : store.size;
    },
    key: (i: number) => [...store.keys()][i] ?? null,
    getItem: (k: string) => (live.blocked ? refuse("SecurityError") : (store.get(k) ?? null)),
    setItem: (k: string, v: string) =>
      change(() => {
        const others = [...store].reduce((n, [key, value]) => n + (key === k ? 0 : key.length + value.length), 0);
        if (others + k.length + v.length > live.room) refuse("QuotaExceededError");
        store.set(k, v);
      }),
    removeItem: (k: string) => change(() => void store.delete(k)),
  };
  const used = () => [...store].reduce((n, [key, value]) => n + key.length + value.length, 0);
  return { store, live, used, all: () => Object.fromEntries(store) };
}
afterEach(() => {
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

/** A station some orbits on. Its ticks aren't run: nothing here reads what they'd change. */
const atOrbit = (station: Station, orbit: number, ticks = 0): Station => ({ ...station, tick: (orbit - 1) * TICKS_PER_ORBIT + ticks });
/** A campaign that has just reached a chapter. */
const inChapter = (station: Station, chapter: number, orbit: number, ticks = 0): Station => {
  const now = atOrbit(station, orbit, ticks);
  return { ...now, campaign: { ...now.campaign!, chapter, chapterStartTick: atOrbit(station, orbit).tick } };
};
const abandon = (station: Station): Station => ({ ...station, abandoned: true, abandonedBecause: "co2" });
const said = (id: string) => earlierPoints(id).map((p) => `${p.kind} ${p.number}`);
const opened = (id: string, point?: EarlierPoint): Station => {
  const result = openGame(id, point);
  if (!result.ok) throw new Error(result.message);
  return result.station;
};

describe("several saved games (#355)", () => {
  it("are kept side by side: each opens as it was left, the latest played first", () => {
    browser();
    const campaign = createCampaign(1);
    const sandbox = createStation();
    expect(keepGame("a", campaign, 1000)).toBe("kept");
    expect(keepGame("b", sandbox, 2000)).toBe("kept");
    // The same station again is another game: importing a file twice makes two.
    expect(keepGame("c", campaign, 1500)).toBe("kept");
    expect(savedGames().map((g) => g.id)).toEqual(["b", "c", "a"]);
    keepGame("a", atOrbit(campaign, 4), 3000);
    expect(savedGames().map((g) => g.id)).toEqual(["a", "b", "c"]);
    expect(opened("a").tick).toBe(3 * TICKS_PER_ORBIT);
    expect(opened("b").campaign).toBeNull();
    expect(opened("c").tick).toBe(0);
  });

  it("show their patch and name, mode, difficulty, chapter, orbit, and when they were last played", () => {
    browser();
    const station = inChapter(createCampaign(1, "easy"), 3, 45);
    keepGame("a", station, 1234);
    expect(savedGames()).toEqual([
      { id: "a", mission: station.mission, campaign: { chapter: 3, complete: false }, difficulty: "easy", orbitType: "LEO", orbit: 45, abandoned: false, playedAt: 1234 },
    ]);
  });

  it("are listed without reading their stations, and a list that's lost is made again from them", () => {
    const { store } = browser();
    keepGame("a", atOrbit(createCampaign(1), 9), 1000);
    keepGame("b", createStation(), 2000);
    const save = store.get("orbitwright.game.a")!;
    store.set("orbitwright.game.a", "not read");
    expect(savedGames().map((g) => g.orbit)).toEqual([1, 9]);

    store.set("orbitwright.game.a", save);
    for (const list of [undefined, "{", "{}", '[null,3,{"id":"a"},{"id":"b","orbit":-1}]']) {
      if (list === undefined) store.delete("orbitwright.games");
      else store.set("orbitwright.games", list);
      expect(savedGames().map((g) => [g.id, g.orbit]).sort(), list).toEqual([["a", 9], ["b", 1]]);
    }
    // A line in the list with no save behind it isn't a game.
    keepGame("a", createCampaign(1), 1000);
    store.delete("orbitwright.game.a");
    expect(savedGames().map((g) => g.id)).toEqual(["b"]);
  });

  it("offers the latest still running to continue, passing over abandoned ones and any that can't be read", () => {
    const { store } = browser();
    expect(latestRunning()).toBeUndefined();
    keepGame("old", createCampaign(1), 1000);
    keepGame("running", createStation(), 2000);
    keepGame("broken", createCampaign(3), 3000);
    keepGame("abandoned", abandon(createCampaign(2)), 4000);
    expect(latestRunning()?.id).toBe("broken");
    store.set("orbitwright.game.broken", "{}");
    expect(openGame("broken").ok).toBe(false);
    expect(latestRunning()?.id).toBe("running");
    // Abandoned, it's still there to look at.
    expect(savedGames()[0]).toMatchObject({ id: "abandoned", abandoned: true });
    expect(opened("abandoned").abandoned).toBe(true);
  });

  it("can be renamed: in the list, in the save, and in the Earlier points it opens", () => {
    browser();
    const station = createCampaign(1);
    keepGame("a", station, 1000);
    expect(renameGame("a", { ...station.mission, name: "  Kettle <b>& Sons " })).toBe("kept");
    expect(savedGames()[0]).toMatchObject({ mission: { name: "Kettle b& Sons" }, playedAt: 1000 });
    expect(opened("a").mission.name).toBe("Kettle b& Sons");
    expect(opened("a", { kind: "chapter", number: 1 }).mission.name).toBe("Kettle b& Sons");
  });

  it("are deleted whole, leaving the others", () => {
    const { store, live, all } = browser();
    keepGame("a", atOrbit(createCampaign(1), 2), 1000);
    keepGame("ab", createCampaign(1), 2000);
    const before = all();
    deleteGame("a");
    expect([...store.keys()].filter((k) => k.startsWith("orbitwright.game.a."))).toEqual([]);
    expect(savedGames().map((g) => g.id)).toEqual(["ab"]);
    expect(said("ab")).toEqual(["chapter 1", "orbit 1"]);
    expect(openGame("a").ok).toBe(false);

    // The page closing half way: wherever it stops, the game is there or it's gone, and the other is untouched.
    for (let changes = 0; changes < 6; changes++) {
      const half = browser(before, { changes });
      deleteGame("a");
      half.live.changes = Infinity;
      const left = savedGames().map((g) => g.id);
      expect(left, `after ${changes}`).toEqual(changes === 0 ? ["ab", "a"] : ["ab"]);
      expect(opened("ab").campaign?.seed).toBe(1);
    }
    live.changes = Infinity;
  });
});

describe("Earlier points (#355, #225)", () => {
  it("are the start of each chapter and the last three orbits, in a campaign only", () => {
    browser();
    const s = createCampaign(1);
    for (const orbit of [1, 2, 3, 4]) keepGame("a", atOrbit(s, orbit));
    keepGame("a", atOrbit(s, 4, 300));
    expect(said("a")).toEqual(["chapter 1", "orbit 2", "orbit 3", "orbit 4"]);
    // Each is the orbit's first save, not its latest.
    expect(opened("a", { kind: "orbit", number: 4 }).tick).toBe(3 * TICKS_PER_ORBIT);
    keepGame("a", inChapter(s, 2, 5));
    expect(said("a")).toEqual(["chapter 1", "chapter 2", "orbit 3", "orbit 4", "orbit 5"]);

    keepGame("b", createStation());
    expect(said("b")).toEqual([]);
    // An abandoned station adds none.
    keepGame("a", abandon(atOrbit(s, 6)));
    expect(said("a")).toEqual(["chapter 1", "chapter 2", "orbit 3", "orbit 4", "orbit 5"]);
  });

  it("belong to their own game, whatever its campaign's seed", () => {
    browser();
    keepGame("a", atOrbit(createCampaign(1), 2));
    keepGame("b", atOrbit(createCampaign(1), 7));
    expect(said("a")).toEqual(["orbit 2"]);
    expect(said("b")).toEqual(["orbit 7"]);
  });

  it("aren't called a chapter's start when the game came in part way through it", () => {
    browser();
    const s = inChapter(createCampaign(1), 3, 20);
    keepGame("a", atOrbit(s, 30));
    expect(said("a")).toEqual(["orbit 30"]);
    keepGame("a", inChapter(s, 4, 31, 400));
    expect(said("a")).toEqual(["chapter 4", "orbit 30", "orbit 31"]);
  });

  it("after going back, drop the orbits that didn't happen, and a chapter reached again starts anew", () => {
    browser();
    const s = createCampaign(1);
    keepGame("a", s);
    keepGame("a", inChapter(s, 2, 5));
    keepGame("a", inChapter(s, 3, 9));
    keepGame("a", inChapter(s, 4, 10));
    expect(said("a")).toEqual(["chapter 1", "chapter 2", "chapter 3", "chapter 4", "orbit 5", "orbit 9", "orbit 10"]);

    // Back to the start of chapter 2. The later chapters stay, in case that was a slip.
    keepGame("a", opened("a", { kind: "chapter", number: 2 }));
    expect(said("a")).toEqual(["chapter 1", "chapter 2", "chapter 3", "chapter 4", "orbit 5"]);
    expect(opened("a", { kind: "chapter", number: 2 }).tick).toBe(4 * TICKS_PER_ORBIT);
    // Reached again, two orbits sooner: chapter 3 starts here now, and the old chapter 4 never came.
    keepGame("a", inChapter(s, 3, 7));
    expect(said("a")).toEqual(["chapter 1", "chapter 2", "chapter 3", "orbit 5", "orbit 7"]);
    expect(opened("a", { kind: "chapter", number: 3 }).tick).toBe(6 * TICKS_PER_ORBIT);
  });
});

describe("a Hard campaign's one save (#248, #355)", () => {
  it("keeps no Earlier points, while Easy and Standard do", () => {
    browser();
    for (const difficulty of ["easy", "standard", "hard"] as const) {
      const s = createCampaign(1, difficulty);
      for (const orbit of [1, 2, 3]) keepGame(difficulty, atOrbit(s, orbit));
      expect(said(difficulty), difficulty).toEqual(difficulty === "hard" ? [] : ["chapter 1", "orbit 1", "orbit 2", "orbit 3"]);
    }
  });

  it("is overwritten as it plays, abandoned or not, and leaves other games' Earlier points alone", () => {
    browser();
    const hard = createCampaign(7, "hard");
    keepGame("other", createCampaign(7));
    keepGame("a", hard);
    keepGame("a", atOrbit(hard, 3));
    expect(opened("a").tick).toBe(2 * TICKS_PER_ORBIT);
    keepGame("a", abandon(atOrbit(hard, 3)));
    expect(opened("a").abandoned).toBe(true);
    expect(said("other")).toEqual(["chapter 1", "orbit 1"]);
  });
});

describe("a browser with no room (#355)", () => {
  const s = createCampaign(1);
  /** Two games, with this much room left. */
  const nearlyFull = (spare: number) => {
    const b = browser();
    keepGame("other", createCampaign(2), 500);
    for (const orbit of [1, 2, 3]) keepGame("a", atOrbit(s, orbit), 1000);
    b.live.room = b.used() + spare;
    return b;
  };

  const long = { ...s.mission, name: "A mission with a very long name" };

  it("goes on keeping the last three orbits while the oldest makes room for the newest", () => {
    nearlyFull(40);
    expect(keepGame("a", atOrbit(s, 4), 2000)).toBe("kept");
    expect(said("a")).toEqual(["chapter 1", "orbit 2", "orbit 3", "orbit 4"]);
  });

  it("keeps the latest save, and gives up this game's own Earlier points for it, one at a time", () => {
    nearlyFull(0);
    // The latest save has grown: the oldest orbit makes way, and nothing more than that.
    const grown = withMission(atOrbit(s, 3, 10), long);
    expect(keepGame("a", grown, 3000)).toBe("no earlier points");
    expect(opened("a").tick).toBe(grown.tick);
    expect(said("a")).toEqual(["chapter 1", "orbit 2", "orbit 3"]);
    expect(said("other")).toEqual(["chapter 1", "orbit 1"]);
  });

  it("gives up orbits for a chapter's start, but no chapter's start for an orbit", () => {
    const b = nearlyFull(40);
    expect(keepGame("a", inChapter(s, 2, 4), 2000)).toBe("no earlier points");
    // Two more to keep, the same size as those that made way for them.
    expect(said("a")).toEqual(["chapter 1", "chapter 2", "orbit 3", "orbit 4"]);
    b.live.room = b.used();
    for (const orbit of [5, 6, 7, 8]) keepGame("a", withMission(atOrbit(s, orbit), long), 3000);
    expect(said("a").slice(0, 2)).toEqual(["chapter 1", "chapter 2"]);
    expect(said("a").at(-1)).toBe("orbit 8");
    expect(opened("a").tick).toBe(7 * TICKS_PER_ORBIT);
  });

  it("removes no game, even when the latest save won't fit at all: the one before it stays", () => {
    const b = browser();
    keepGame("other", createStation(), 500);
    keepGame("a", createStation(), 1000);
    b.live.room = b.used();
    const before = b.all();
    // A campaign's save is far bigger than what's there.
    expect(keepGame("a", s, 2000)).toBe("full");
    expect(keepGame("new", s, 3000)).toBe("full");
    expect(b.all()).toEqual(before);
    expect(savedGames().map((g) => g.id)).toEqual(["a", "other"]);
  });

  it("gives up Earlier points for the list too", () => {
    const b = nearlyFull(4);
    const before = b.store.get("orbitwright.games")!.length;
    // The save fits in what's left, but the list's line doesn't: a later time to write, with more figures in it.
    expect(keepGame("a", atOrbit(s, 3), 1_000_000_000)).toBe("no earlier points");
    expect(b.store.get("orbitwright.games")!.length).toBeGreaterThan(before + 4);
    expect(savedGames()[0]).toMatchObject({ id: "a", playedAt: 1_000_000_000 });
    expect(said("a")).toEqual(["chapter 1", "orbit 2", "orbit 3"]);
  });

  it("says storage is blocked when it is, and lists nothing", () => {
    browser({}, { blocked: true });
    expect(keepGame("a", s)).toBe("blocked");
    expect(savedGames()).toEqual([]);
    expect(latestRunning()).toBeUndefined();
    expect(earlierPoints("a")).toEqual([]);
    expect(openGame("a").ok).toBe(false);
    expect(() => deleteGame("a")).not.toThrow();
    expect(bringInFormerGames().message).toBe("");
  });
});

describe("a save that can't be read (#355)", () => {
  it("stays in the list, and is set aside, not lost, once its game is carried on from an Earlier point", () => {
    const { store } = browser();
    const s = createCampaign(1);
    keepGame("a", s, 1000);
    keepGame("a", atOrbit(s, 2), 1000);
    store.set("orbitwright.game.a", '{"game":"orbitwright","version":99}');
    const refused = openGame("a");
    expect(refused).toMatchObject({ ok: false, message: expect.stringContaining("newer version") });
    expect(savedGames()).toMatchObject([{ id: "a", unreadable: true, orbit: 2 }]);
    expect(said("a")).toEqual(["chapter 1", "orbit 1", "orbit 2"]);

    keepGame("a", opened("a", { kind: "orbit", number: 1 }), 2000);
    expect(store.get("orbitwright.game.a.unreadable")).toBe('{"game":"orbitwright","version":99}');
    expect(savedGames()[0]!.unreadable).toBeUndefined();
    expect(opened("a").tick).toBe(0);
  });

  it("is an ordinary game again once a later version of the game can read it", () => {
    const { store } = browser();
    keepGame("a", createCampaign(1), 1000);
    const save = store.get("orbitwright.game.a")!;
    store.set("orbitwright.game.a", "{}");
    openGame("a");
    store.set("orbitwright.game.a", save);
    expect(openGame("a").ok).toBe(true);
    expect(savedGames()[0]!.unreadable).toBeUndefined();
  });
});

describe("the game kept before there could be several (#355)", () => {
  const s = createCampaign(42);
  const point = (station: Station, by: { chapter: number } | { orbit: number }) => ({ seed: station.campaign!.seed, ...by, save: saveStation(station) });
  /** What the game kept before #355: one autosave, one campaign's chapter starts, and its last three orbits. */
  const former = (station: Station): Record<string, string> => ({
    "orbitwright.look": "schematic",
    "orbitwright.autosave": saveStation(station),
    "orbitwright.campaign.chapters": JSON.stringify([point(s, { chapter: 1 }), point(inChapter(s, 2, 6), { chapter: 2 })]),
    "orbitwright.campaign.backups": JSON.stringify([7, 8, 9].map((orbit) => point(atOrbit(s, orbit), { orbit }))),
  });
  const latest = inChapter(s, 2, 9, 200);
  const FORMER = ["orbitwright.autosave", "orbitwright.campaign.chapters", "orbitwright.campaign.backups"];
  const allHere = ["chapter 1", "chapter 2", "orbit 7", "orbit 8", "orbit 9"];

  it("becomes a saved game with its Earlier points, once", () => {
    const { store } = browser(former(latest));
    expect(bringInFormerGames(5000).message).toBe("");
    const games = savedGames();
    expect(games).toMatchObject([{ orbit: 9, campaign: { chapter: 2 }, mission: s.mission, playedAt: 5000 }]);
    expect(opened(games[0]!.id).tick).toBe(latest.tick);
    expect(said(games[0]!.id)).toEqual(allHere);
    expect(opened(games[0]!.id, { kind: "orbit", number: 8 }).tick).toBe(7 * TICKS_PER_ORBIT);
    for (const key of FORMER) expect(store.has(key), key).toBe(false);
    expect(store.get("orbitwright.look")).toBe("schematic");

    bringInFormerGames(6000);
    expect(savedGames()).toEqual(games);
  });

  it("loses nothing and doubles nothing if the page closes half way, wherever it stops", () => {
    let finished = false;
    for (let changes = 0; !finished; changes++) {
      const b = browser(former(latest), { changes });
      bringInFormerGames(5000);
      finished = b.live.changes > 0;
      b.live.changes = Infinity;
      bringInFormerGames(6000);
      const games = savedGames();
      expect(games.length, `after ${changes}`).toBe(1);
      expect(opened(games[0]!.id).tick).toBe(latest.tick);
      expect(said(games[0]!.id), `after ${changes}`).toEqual(allHere);
      for (const key of FORMER) expect(b.store.has(key), `${key} after ${changes}`).toBe(false);
      expect(changes).toBeLessThan(40);
    }
  });

  it("isn't mixed up with a later one: an old page left open can write another", () => {
    const { store } = browser(former(latest));
    bringInFormerGames(5000);
    const first = savedGames()[0]!.id;
    keepGame(first, atOrbit(latest, 12), 6000);
    store.set("orbitwright.autosave", saveStation(atOrbit(latest, 10)));
    bringInFormerGames(7000);
    expect(savedGames().map((g) => g.orbit)).toEqual([10, 12]);
    expect(opened(first).tick).toBe(11 * TICKS_PER_ORBIT);
  });

  it("moves across in place when there's no room for two copies", () => {
    const kept = former(latest);
    for (const spare of [0, 100, 60_000, 150_000]) {
      const b = browser(kept);
      b.live.room = b.used() + spare;
      expect(bringInFormerGames(5000).message, `${spare} spare`).toBe("");
      const [game] = savedGames();
      expect(opened(game!.id).tick).toBe(latest.tick);
      expect(said(game!.id), `${spare} spare`).toEqual(allHere);
      for (const key of FORMER) expect(b.store.has(key), key).toBe(false);
    }
  });

  it("is left exactly as it was when it can't be written at all, and the player is told", () => {
    const b = browser({ "orbitwright.autosave": saveStation(createStation()), "orbitwright.look": "schematic" });
    const cases = [
      () => [],
      // Beside another game, with its line in the list.
      () => {
        keepGame("another", s, 900);
        return ["another"];
      },
    ];
    for (const games of cases) {
      b.live.room = Infinity;
      const others = games();
      const before = b.all();
      for (const spare of [0, 30, 200]) {
        b.live.room = b.used() + spare;
        expect(bringInFormerGames(5000).message, `${spare} spare`).toContain("no room");
        expect(b.all(), `${spare} spare`).toEqual(before);
        expect(savedGames().map((g) => g.id)).toEqual(others);
      }
    }
    // There's room the next time.
    b.live.room = Infinity;
    expect(bringInFormerGames(6000).message).toBe("");
    expect(savedGames()).toHaveLength(2);
  });

  it("goes back to its last Earlier point when it can't be read, and is set aside", () => {
    const { store } = browser({ ...former(latest), "orbitwright.autosave": '{"game":"orbitwright","version":6}' });
    const { message } = bringInFormerGames(5000);
    expect(message).toContain("couldn't be read");
    expect(message).toContain("orbit 9");
    expect(store.get("orbitwright.autosave.unreadable")).toBe('{"game":"orbitwright","version":6}');
    expect(store.has("orbitwright.autosave")).toBe(false);
    const game = savedGames()[0]!;
    expect(opened(game.id).tick).toBe(8 * TICKS_PER_ORBIT);
    expect(said(game.id)).toEqual(allHere);
  });

  it("is only set aside when there's nothing to go back to", () => {
    const { store } = browser({ "orbitwright.autosave": "{" });
    expect(bringInFormerGames().message).toContain("couldn't be read");
    expect(store.get("orbitwright.autosave.unreadable")).toBe("{");
    expect(savedGames()).toEqual([]);
    // Said once: it stays set aside.
    expect(bringInFormerGames().message).toBe("");
    expect(store.get("orbitwright.autosave.unreadable")).toBe("{");
  });

  it("comes back if it was set aside by an earlier version and can be read now", () => {
    const { store } = browser({ "orbitwright.autosave": saveStation(createStation()), "orbitwright.autosave.unreadable": saveStation(latest) });
    bringInFormerGames(5000);
    expect(savedGames().map((g) => g.campaign?.chapter)).toEqual([undefined, 2]);
    expect(store.has("orbitwright.autosave.unreadable")).toBe(false);
  });

  it("brings back a campaign whose Earlier points outlived it", () => {
    browser(former(createStation()));
    bringInFormerGames(5000);
    const games = savedGames();
    expect(games.map((g) => [g.campaign?.chapter, g.orbit])).toEqual([[undefined, 1], [1, 9]]);
    expect(said(games[0]!.id)).toEqual([]);
    expect(said(games[1]!.id)).toEqual(allHere);
  });

  it("keeps Hard's one save, still with nothing to go back to", () => {
    const hard = atOrbit(createCampaign(5, "hard"), 4);
    browser({ "orbitwright.autosave": saveStation(hard) });
    bringInFormerGames(5000);
    const [game] = savedGames();
    expect(game).toMatchObject({ difficulty: "hard", orbit: 4 });
    expect(said(game!.id)).toEqual([]);
  });

  it("isn't there on a first visit", () => {
    const { all } = browser();
    expect(bringInFormerGames().message).toBe("");
    expect(savedGames()).toEqual([]);
    expect(all()).toEqual({});
  });
});

describe("a real station's save", () => {
  it("opens as it was kept", () => {
    browser();
    const played = advance(createCampaign(11), 300);
    keepGame("a", played);
    expect({ ...opened("a"), history: [] }).toEqual({ ...played, history: [] });
  });
});
