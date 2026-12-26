// Which music plays and when (#378), decided without a browser.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createCampaign, createStation, withFire, type Station } from "../sim";
import { ARRIVING, CALM_AFTER, conductor, CRISIS_AFTER, HUSHED, inCrisis, LASTS, PAUSED, PIECES, QUIET, type Piece, type PieceId, type Scene } from "./music";

const title: Scene = { at: "title", paused: false, crisis: false };
const play: Scene = { ...title, at: "play" };
const trouble: Scene = { ...play, crisis: true };
const withCrisis: Partial<Record<PieceId, Piece>> = { ...PIECES, oasis: { for: "crisis", level: 1 } };

/** Listens a second at a time, each piece starting as soon as it's asked for; gives what changed and when. */
function listen(scenes: (at: number) => Scene, seconds: number, { pieces = PIECES as Partial<Record<PieceId, Piece>>, random = Math.random, gone = [] as PieceId[] } = {}) {
  const leads = conductor(random, pieces);
  for (const id of gone) leads.missing(id);
  const heard: { at: number; piece: PieceId | null }[] = [];
  let playing: PieceId | null = null;
  for (let now = 0; now <= seconds; now++) {
    const { piece } = leads.cue(now, scenes(now));
    if (piece === playing) continue;
    heard.push({ at: now, piece });
    playing = piece;
    if (piece) leads.started(now);
  }
  return heard;
}

describe("music at the title and in play", () => {
  it("plays the title's piece at once, and a game's after its own sounds have been heard", () => {
    expect(listen(() => title, 5)).toEqual([{ at: 0, piece: "royal-palace" }]);
    const [first, left, second] = listen((at) => (at < 20 ? title : play), 60);
    expect(first!.piece).toBe("royal-palace");
    expect(left).toEqual({ at: 20, piece: null });
    expect(second!.at).toBe(20 + ARRIVING);
    expect(PIECES[second!.piece!].for).toBe("play");
  });

  it("leaves one to two minutes of quiet between pieces, and never plays the same one twice running", () => {
    const heard = listen(() => play, 4 * 3600);
    const starts = heard.filter((h) => h.piece);
    expect(starts.length).toBeGreaterThan(40);
    heard.forEach((h, i) => {
      const next = heard[i + 1];
      if (!next) return;
      if (h.piece) expect(next).toEqual({ at: h.at + LASTS, piece: null });
      else {
        expect(next.at - h.at).toBeGreaterThanOrEqual(QUIET);
        expect(next.at - h.at).toBeLessThanOrEqual(2 * QUIET + 1);
      }
    });
    starts.slice(1).forEach((h, i) => expect(h.piece).not.toBe(starts[i]!.piece));
    expect(new Set(starts.map((h) => h.piece))).toEqual(new Set(["grassland", "desert", "oasis", "volcanic-ascent"]));
  });

  it("carries on, quieter, while paused; Camera mode has it in full", () => {
    const leads = conductor(() => 0);
    expect(leads.cue(0, play).loud).toBe(1);
    expect(leads.cue(1, { ...play, paused: true }).loud).toBe(PAUSED);
    expect(leads.cue(2, { ...play, at: "camera", paused: true }).loud).toBe(1);
  });

  it("passes over a piece that can't be had, and is silent with none", () => {
    const pieces = new Set(listen(() => play, 3600, { gone: ["desert", "oasis"] }).map((h) => h.piece));
    expect(pieces).toEqual(new Set([null, "grassland", "volcanic-ascent"]));
    expect(listen(() => play, 3600, { gone: Object.keys(PIECES) as PieceId[] })).toEqual([]);
    // The last one left is all there is.
    expect(listen(() => play, 1000, { gone: ["desert", "oasis", "grassland"] }).filter((h) => h.piece).length).toBeGreaterThan(2);
  });
});

describe("music in a crisis", () => {
  it("changes once trouble has lasted, goes on without quiet, and eases after half a minute of calm", () => {
    const heard = listen((at) => (at >= 100 && at < 1000 ? trouble : play), 1300, { pieces: withCrisis });
    const during = heard.filter((h) => h.at >= 100 && h.at < 1000 + CALM_AFTER);
    expect(during[0]).toEqual({ at: 100 + CRISIS_AFTER, piece: "oasis" });
    expect(during.every((h) => h.piece === "oasis")).toBe(true);
    const calm = heard.filter((h) => h.at >= 1000);
    expect(calm[0]).toEqual({ at: 1000 + CALM_AFTER, piece: null });
    expect(calm[1]!.at).toBe(1000 + CALM_AFTER + QUIET);
  });

  it("isn't changed by a moment's trouble, nor ended by a moment's calm", () => {
    expect(listen((at) => (at % 50 === 0 ? trouble : play), 150, { pieces: withCrisis }).some((h) => h.piece === "oasis")).toBe(false);
    const heard = listen((at) => (at % 50 < CALM_AFTER - 1 ? play : trouble), 600, { pieces: withCrisis }).filter((h) => h.at > 60);
    expect(heard).toEqual([]);
  });

  it("with no piece of its own, or one that can't be had, hushes the calm music", () => {
    for (const leads of [conductor(() => 0), conductor(() => 0, withCrisis)]) {
      leads.missing("oasis");
      expect(leads.cue(0, trouble).loud).toBe(1);
      const cue = leads.cue(ARRIVING, trouble);
      expect(cue).toEqual({ piece: "grassland", loud: HUSHED });
      expect(leads.cue(ARRIVING + 1, play).loud).toBe(HUSHED);
      expect(leads.cue(ARRIVING + 1 + CALM_AFTER, play)).toEqual({ piece: "grassland", loud: 1 });
    }
  });

  it("is a fire, a leak the crew know of or a module in red, and never a leak they don't", () => {
    const base = createCampaign(1);
    const moduleId = base.modules[0]!.id;
    expect(inCrisis(base)).toBe(false);
    expect(inCrisis(createStation())).toBe(false);
    expect(inCrisis(withFire(base, moduleId))).toBe(true);
    const leaking = (found: boolean): Station => ({ ...base, leaks: [{ moduleId, size: "small", found }] });
    expect(inCrisis(leaking(false))).toBe(false);
    expect(inCrisis(leaking(true))).toBe(true);
    const airless: Station = { ...base, pressure: Object.fromEntries(base.modules.map((m) => [m.id, 20])) as Station["pressure"] };
    expect(inCrisis(airless)).toBe(true);
    expect(inCrisis({ ...airless, abandoned: true })).toBe(false);
  });
});

it("every piece is kept with the game, twice, for any browser", () => {
  for (const id of Object.keys(PIECES)) for (const kind of ["ogg", "mp3"]) expect(existsSync(join(import.meta.dirname, "../assets/music", `${id}.${kind}`)), `${id}.${kind}`).toBe(true);
});
