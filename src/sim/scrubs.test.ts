// Scrubbed launches (#234, rule R18): from chapter 2 a launch can be held on the
// ground at its window by weather or a fault, and flies at the next window.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  createCampaign,
  LAUNCH_TRANSIT_ORBITS,
  LAUNCH_WINDOW_ORBITS,
  launchStorms,
  launchWindowsAfter,
  LAUNCH_SITES,
  loadStation,
  saveStation,
  SCRUBS,
  scrubRoll,
  scrubsPossible,
  TICKS_PER_ORBIT,
  type Command,
  type Manifest,
  type Station,
} from "./index";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const news = (station: Station) => campaign(station).news.map((n) => n.text);
const cargo: Manifest = { equipment: {}, food: 30, water: 0 };
const WINDOW = LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT;
const ok = (station: Station, command: Command): Station => {
  const r = applyCommand(station, command);
  if (!r.ok) throw new Error(r.message);
  return r.station;
};

/** The first seed whose first launch scrubs (or, with `scrubs` false, flies), for weather or a fault if `weather` is given. */
function seedWhere(scrubs: boolean, odds = SCRUBS.odds.standard, weather?: boolean): number {
  for (let seed = 1; seed < 10_000; seed++) {
    const id = campaign(createCampaign(seed)).nextLaunchId;
    const roll = scrubRoll(seed, id);
    if (roll.value < odds === scrubs && (weather === undefined || roll.reason.weather === weather)) return seed;
  }
  throw new Error("no such seed");
}

/** A campaign in `chapter`, with one cargo launch booked for the next window. */
function booked(seed: number, chapter = 2): { station: Station; window: number } {
  const c = createCampaign(seed);
  const s: Station = { ...c, campaign: { ...campaign(c), chapter, money: 500 } };
  const window = launchWindowsAfter(s.tick, 1)[0] as number;
  return { station: ok(s, { type: "order-launch", vehicle: "light-cargo", window, manifest: cargo }), window };
}
const toTick = (station: Station, tick: number) => advance(station, tick - station.tick);

describe("scrubbed launches (#234)", () => {
  it("holds a launch that rolls a scrub to the next window, with everything aboard and the price unchanged", () => {
    const { station, window } = booked(seedWhere(true));
    const before = campaign(station).launches[0];
    const s = toTick(station, window);
    const launch = campaign(s).launches[0];
    expect(launch).toMatchObject({ id: before?.id, window: window + WINDOW, manifest: cargo, paid: before?.paid, scrubbed: true });
    expect(news(s).some((t) => t.startsWith("Launch scrubbed: the light cargo vehicle stays on the ground for "))).toBe(true);
    // It arrives a window late, cargo and all.
    const arrived = toTick(s, window + WINDOW + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT);
    expect(campaign(arrived).launches).toHaveLength(0);
    expect(campaign(arrived).arrivals).toHaveLength(1);
    expect(campaign(arrived).arrivals[0]?.cargo?.food).toBe(cargo.food);
  });

  it("never scrubs the same launch twice", () => {
    const { station, window } = booked(seedWhere(true));
    const once = toTick(station, window);
    const later = toTick(once, window + WINDOW);
    expect(campaign(later).launches[0]?.window).toBe(window + WINDOW);
    expect(news(later).filter((t) => t.startsWith("Launch scrubbed"))).toHaveLength(1);
  });

  it("lets a launch that rolls no scrub lift off on time", () => {
    const { station, window } = booked(seedWhere(false));
    const s = toTick(station, window);
    expect(campaign(s).launches[0]).toMatchObject({ window });
    expect(campaign(s).launches[0]?.scrubbed).toBeUndefined();
  });

  it("never scrubs in chapter 1", () => {
    const { station, window } = booked(seedWhere(true), 1);
    expect(scrubsPossible(station)).toBe(false);
    expect(campaign(toTick(station, window)).launches[0]).toMatchObject({ window });
  });

  it("scrubs twice as often on Hard as on Standard", () => {
    expect(SCRUBS.odds.hard).toBeCloseTo(2 * SCRUBS.odds.standard, 9);
    const seed = seedWhere(true, SCRUBS.odds.hard);
    const { station, window } = booked(seed);
    const hard = toTick({ ...station, difficulty: "hard" }, window);
    expect(campaign(hard).launches[0]?.scrubbed).toBe(true);
  });

  it("scrubs about one launch in ten on Standard, the same way every time for a seed", () => {
    let scrubbed = 0;
    for (let seed = 1; seed <= 2000; seed++) if (scrubRoll(seed, 1).value < SCRUBS.odds.standard) scrubbed++;
    expect(scrubbed / 2000).toBeGreaterThan(0.08);
    expect(scrubbed / 2000).toBeLessThan(0.12);
    expect(scrubRoll(7, 3)).toEqual(scrubRoll(7, 3));
  });

  it("never scrubs while launches are grounded by the Escalation", () => {
    const { station, window } = booked(seedWhere(true));
    const c = campaign(station);
    const grounded: Station = { ...station, campaign: { ...c, escalation: { at: 0, length: 100 * TICKS_PER_ORBIT, bloc: "talon", began: true } } };
    expect(campaign(toTick(grounded, window)).launches[0]).toMatchObject({ window });
  });

  it("keeps a scrubbed launch scrubbed when it's changed, and through a save", () => {
    const { station, window } = booked(seedWhere(true));
    const s = toTick(station, window);
    const id = campaign(s).launches[0]?.id as number;
    const changed = ok(s, { type: "change-launch", launchId: id, vehicle: "light-cargo", window: window + WINDOW, manifest: { ...cargo, food: 40 } });
    expect(campaign(changed).launches[0]?.scrubbed).toBe(true);
    const loaded = loadStation(saveStation(changed));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(campaign(loaded.station).launches[0]?.scrubbed).toBe(true);
  });

  it("names the launch site when the weather holds a launch, and not for a fault (#286)", () => {
    const weather = booked(seedWhere(true, SCRUBS.odds.standard, true));
    const stormy = news(toTick(weather.station, weather.window)).find((t) => t.startsWith("Launch scrubbed"));
    expect(stormy).toContain(LAUNCH_SITES["light-cargo"].name);
    const fault = booked(seedWhere(true, SCRUBS.odds.standard, false));
    const faulty = news(toTick(fault.station, fault.window)).find((t) => t.startsWith("Launch scrubbed"));
    expect(faulty).toBeDefined();
    expect(faulty).not.toContain(LAUNCH_SITES["light-cargo"].name);
  });
});

describe("storms over launch sites (#286)", () => {
  const BUILD = SCRUBS.storm.buildsOrbits * TICKS_PER_ORBIT;
  const LINGER = SCRUBS.storm.lingersOrbits * TICKS_PER_ORBIT;
  const strengthAt = (station: Station, tick: number) => launchStorms(toTick(station, tick))[0]?.strength ?? 0;

  it("builds over the launch site before a weather scrub the sim then rolls, holds while it's held, and clears after it flies", () => {
    const { station, window } = booked(seedWhere(true, SCRUBS.odds.standard, true));
    expect(strengthAt(station, window - BUILD - 1)).toBe(0);
    // Predicted ahead: half built an orbit before the window, over the light cargo vehicle's site.
    const ahead = launchStorms(toTick(station, window - BUILD / 2));
    expect(ahead).toHaveLength(1);
    expect(ahead[0]?.site).toEqual(LAUNCH_SITES["light-cargo"]);
    expect(ahead[0]?.strength).toBeCloseTo(0.5, 5);
    // And the sim holds it, for weather.
    const held = toTick(station, window);
    expect(campaign(held).launches[0]?.scrubbed).toBe(true);
    expect(strengthAt(station, window)).toBe(1);
    expect(strengthAt(station, window + WINDOW)).toBe(1);
    expect(strengthAt(station, window + WINDOW + LINGER / 2)).toBeCloseTo(0.5, 5);
    expect(strengthAt(station, window + WINDOW + LINGER)).toBe(0);
  });

  it("leaves clear skies for a fault scrub and a launch that flies on time", () => {
    for (const { station, window } of [booked(seedWhere(true, SCRUBS.odds.standard, false)), booked(seedWhere(false))]) {
      for (const t of [window - BUILD / 2, window, window + WINDOW / 2, window + WINDOW + LINGER / 2]) expect(strengthAt(station, t)).toBe(0);
    }
  });

  it("is never there when launches can't be scrubbed: in chapter 1, on Easy, or in the sandbox", () => {
    const seed = seedWhere(true, SCRUBS.odds.standard, true);
    const chapter1 = booked(seed, 1);
    expect(strengthAt(chapter1.station, chapter1.window - BUILD / 2)).toBe(0);
    const easy = booked(seed);
    expect(strengthAt({ ...easy.station, difficulty: "easy" }, easy.window - BUILD / 2)).toBe(0);
    expect(launchStorms({ ...easy.station, campaign: null })).toEqual([]);
  });
});
