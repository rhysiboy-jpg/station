import { describe, expect, it } from "vitest";
import { createCampaign, summaryOf } from "../sim";
import type { SavedGame } from "./savedGames";
import { atTitle, back, escDoes, movedChoice, NOTHING_OPEN, opened, showing, titleOffer, type Screens } from "./screens";

describe("which screen shows (#356)", () => {
  it("opens each over the last, and Back returns the way they came", () => {
    const title = opened([], "title");
    const load = opened(title, "load game");
    expect(showing(load)).toBe("load game");
    expect(atTitle(load)).toBe(true);
    expect(back(load)).toEqual(title);
    expect(back(title)).toBe(title);
    // Opened during play, Back is the game again.
    expect(atTitle(opened([], "new game"))).toBe(false);
    expect(showing(back(opened([], "new game")))).toBeNull();
  });

  it("closes everything else to go to the title", () => {
    expect(opened(["new game"], "title")).toEqual(["title"]);
  });

  it("has nothing under the demo's end: only the title comes after it (#414)", () => {
    const over = opened(["pause"], "demo over");
    expect(over).toEqual(["demo over"]);
    expect(back(over)).toBe(over);
    expect(escDoes(over, NOTHING_OPEN)).toBe("nothing");
    expect(atTitle(over)).toBe(false);
  });

  it("Esc goes back from a screen, does nothing at the title, and in play puts away what's open before it stops the game (#360)", () => {
    const at = (screens: Screens, play = {}) => escDoes(screens, { ...NOTHING_OPEN, ...play });
    expect(at(["title", "new game"])).toBe("back");
    expect(at(["new game"])).toBe("back");
    expect(at(["title"])).toBe("nothing");
    // Whatever was in hand waits under a screen.
    expect(at(["title"], { window: true, tool: true })).toBe("nothing");
    expect(at([], { window: true, tool: true, selection: true })).toBe("close window");
    expect(at([], { tool: true })).toBe("put down");
    expect(at([], { selection: true })).toBe("put down");
    expect(at([])).toBe("pause");
    // A Decision keeps its place; a tool in hand is put down even while one waits for it.
    expect(at([], { asked: true })).toBe("answer first");
    expect(at([], { asked: true, tool: true })).toBe("put down");
    // The Pause screen, and what opens from it, go back one at a time.
    expect(at(["pause", "settings"])).toBe("back");
    expect(showing(back(opened(["pause"], "this game")))).toBe("pause");
    expect(at(["pause"])).toBe("back");
    expect(atTitle(["pause", "settings"])).toBe(false);
  });
});

describe("what the Title screen offers (#356)", () => {
  const game = (id: string, more: Partial<SavedGame> = {}): SavedGame => ({ id, playedAt: 1, ...summaryOf(createCampaign(1)), ...more });

  it("offers a new game first when there's nothing to go on with, and nothing that isn't there", () => {
    expect(titleOffer([])).toEqual({ choices: ["new game", "settings", "credits"], continues: null, pictures: null });
  });

  it("puts Continue first, with the latest game", () => {
    const [latest, older] = [game("latest"), game("older")];
    expect(titleOffer([latest, older])).toEqual({ choices: ["continue", "new game", "load game", "settings", "credits"], continues: latest, pictures: latest });
  });

  it("doesn't go on with a game the demo won't play, which Load still has (#414)", () => {
    const [past, early] = [game("past"), game("early")];
    expect(titleOffer([past, early], false, (g) => g !== past).continues).toBe(early);
    expect(titleOffer([past], false, () => false)).toMatchObject({ choices: ["new game", "load game", "settings", "credits"], continues: null, pictures: past });
  });

  it("skips abandoned games and any that can't be read, which Load still has", () => {
    const [lost, broken, running] = [game("lost", { abandoned: true }), game("broken", { unreadable: true }), game("running")];
    expect(titleOffer([lost, broken, running])).toMatchObject({ choices: ["continue", "new game", "load game", "settings", "credits"], continues: running, pictures: running });
    // Nothing running: the player's own station is still the picture, if it can be read.
    expect(titleOffer([broken, lost])).toEqual({ choices: ["new game", "load game", "settings", "credits"], continues: null, pictures: lost });
    expect(titleOffer([broken])).toEqual({ choices: ["new game", "load game", "settings", "credits"], continues: null, pictures: null });
  });
});

describe("moving through a menu by keyboard (#356)", () => {
  it("goes up and down, round the ends, and to the first and last", () => {
    expect(movedChoice(0, "ArrowDown", 3)).toBe(1);
    expect(movedChoice(2, "ArrowDown", 3)).toBe(0);
    expect(movedChoice(0, "ArrowUp", 3)).toBe(2);
    expect(movedChoice(1, "Home", 3)).toBe(0);
    expect(movedChoice(1, "End", 3)).toBe(2);
    expect(movedChoice(-1, "ArrowDown", 3)).toBe(0);
    expect(movedChoice(-1, "ArrowUp", 3)).toBe(2);
    expect(movedChoice(1, "Enter", 3)).toBeNull();
    expect(movedChoice(0, "ArrowDown", 0)).toBeNull();
  });
});
