// The Launch stand-down and the Reserve (#168): without warning a launch fails
// and every launch is grounded for a while; the Reserve says how long the
// station could last with no launches at all.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  CHAPTERS,
  createCampaign,
  launchWindowsAfter,
  loadStation,
  RESERVE,
  reserveLevel,
  reserveOf,
  saveStation,
  SERVICE_SPARES,
  STAND_DOWN,
  TICKS_PER_ORBIT,
  wornPieces,
  type Command,
  type CommandResult,
  type Manifest,
  type Station,
} from "./index";
import { stepChapters } from "./chapters";
import { newStandDown } from "./standDown";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const news = (station: Station) => campaign(station).news.map((n) => n.text);
const cargo: Manifest = { equipment: {}, food: 30, water: 0 };
const order = (window: number): Command => ({ type: "order-launch", vehicle: "light-cargo", window, manifest: cargo });

/** A campaign that has just opened chapter 4, with money to spend. */
function opened(seed = 1): Station {
  const c = createCampaign(seed);
  const s = stepChapters({ ...c, campaign: { ...campaign(c), chapter: 3, milestonesMet: CHAPTERS[2]?.milestones.map((_, i) => i) ?? [] } });
  return { ...s, campaign: { ...campaign(s), money: 500 } };
}
/** Brings the stand-down to `orbits` from now, keeping its seeded length. */
const soon = (station: Station, orbits: number): Station => {
  const s = campaign(station).standDown;
  if (!s) throw new Error("no stand-down");
  return { ...station, campaign: { ...campaign(station), standDown: { ...s, at: station.tick + Math.round(orbits * TICKS_PER_ORBIT) } } };
};

describe("the launch stand-down", () => {
  it("comes 20 to 35 orbits into chapter 4 and lasts 10 to 14, seeded, without warning", () => {
    const starts = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      const station = opened(seed);
      const s = campaign(station).standDown;
      if (!s) throw new Error("no stand-down");
      const orbitsIn = (s.at - station.tick) / TICKS_PER_ORBIT;
      expect(orbitsIn).toBeGreaterThanOrEqual(STAND_DOWN.startOrbits.min);
      expect(orbitsIn).toBeLessThanOrEqual(STAND_DOWN.startOrbits.max);
      expect(s.length / TICKS_PER_ORBIT).toBeGreaterThanOrEqual(STAND_DOWN.lengthOrbits.min);
      expect(s.length / TICKS_PER_ORBIT).toBeLessThanOrEqual(STAND_DOWN.lengthOrbits.max);
      expect(newStandDown(seed, station.tick)).toEqual(s);
      starts.add(Math.round(orbitsIn));
    }
    expect(starts.size).toBeGreaterThan(5);
  });

  it("fails the player's booked cargo launch with half its price back, refunds the others inside it, and lets in-flight launches arrive", () => {
    const station = opened();
    const [w1, w2, w3] = launchWindowsAfter(station.tick, 3) as [number, number, number];
    // One launch lifts off; then the stand-down comes with two more booked.
    const flying = advance(run(station, order(w1)), w1 - station.tick + 10);
    const booked = run(flying, order(w2), order(w3));
    const [, second, third] = campaign(booked).launches;
    if (!second || !third) throw new Error("not booked");
    const grounded = advance(soon(booked, 0.01), Math.round(0.01 * TICKS_PER_ORBIT) + 2);
    const s = campaign(grounded).standDown;
    expect(s?.began).toBe(true);
    // Only the one in flight is left; the money came back.
    expect(campaign(grounded).launches.map((l) => l.window)).toEqual([w1]);
    const back = campaign(grounded).moneyThisOrbit.filter((m) => /insurance|stood down/.test(m.title ?? ""));
    expect(back.map((m) => m.amount)).toEqual([second.paid * STAND_DOWN.insurance, third.paid]);
    expect(news(grounded).some((t) => /^Launch failure! Your/.test(t))).toBe(true);
    expect(news(grounded).some((t) => /about 12 orbits/.test(t))).toBe(true);
    // The one in flight still arrives.
    const arrived = campaign(advance(grounded, 3 * TICKS_PER_ORBIT)).record.launchesArrived;
    expect(arrived).toBe(campaign(grounded).record.launchesArrived + 1);
  });

  it("refuses orders while launches are grounded, then lets them fly again, meeting the last milestone", () => {
    // No fires or failures to tend meanwhile: the first fire is past, and nothing is worn.
    const calm = opened();
    const f = campaign(calm).failures;
    if (!f) throw new Error("no wear");
    const { firstFireAt: _due, ...past } = f;
    const quiet: Station = { ...calm, wear: {}, campaign: { ...campaign(calm), failures: { ...past, firstFire: "out" } } };
    const station = soon(quiet, 0.01);
    const grounded = advance(station, Math.round(0.01 * TICKS_PER_ORBIT) + 2);
    const s = campaign(grounded).standDown;
    if (!s) throw new Error("no stand-down");
    const window = launchWindowsAfter(grounded.tick, 1)[0] as number;
    expect(applyCommand(grounded, order(window))).toMatchObject({ ok: false, reason: "stand-down", message: expect.stringMatching(/grounded/) });
    expect(news(grounded).some((t) => /No cargo of yours/.test(t))).toBe(true);
    const back = advance(grounded, s.at + s.length - grounded.tick + 2);
    expect(campaign(back).standDown?.through).toBe(true);
    expect(back.abandoned).toBe(false);
    expect(news(back).some((t) => /cleared to fly again/.test(t))).toBe(true);
    const index = CHAPTERS[3]?.milestones.findIndex((m) => m.kind === "throughStandDown") ?? -1;
    expect(campaign(back).milestonesMet).toContain(index);
    expect(applyCommand(back, order(launchWindowsAfter(back.tick, 1)[0] as number)).ok).toBe(true);
  });

  it("is kept in saves; a chapter 4 save without one gets it on loading", () => {
    const station = opened();
    const loaded = loadStation(saveStation(station));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(campaign(loaded.station).standDown).toEqual(campaign(station).standDown);
    const file = JSON.parse(saveStation(station));
    delete file.station.campaign.standDown;
    const old = loadStation(JSON.stringify(file));
    if (!old.ok) throw new Error(old.message);
    expect(campaign(old.station).standDown).toEqual(newStandDown(campaign(station).seed, station.tick));
    expect(campaign(old.station).cargo.spares).toBe(campaign(station).cargo.spares);
  });
});

describe("the reserve", () => {
  it("is there from chapter 4 only", () => {
    expect(reserveOf(createCampaign(1))).toBeNull();
    expect(reserveOf(opened())).not.toBeNull();
  });

  it("is yellow below 12 orbits and red below 6", () => {
    expect(reserveLevel(RESERVE.yellow)).toBe("ok");
    expect(reserveLevel(RESERVE.yellow - 0.1)).toBe("yellow");
    expect(reserveLevel(RESERVE.red - 0.1)).toBe("red");
  });

  it("is the shortest supply, spare parts allowing for the wear to come", () => {
    const station = opened();
    const pieces = wornPieces(station).length;
    // Spare parts for a service of every piece each time it reaches half worn.
    const withSpares = (spares: number): Station => ({ ...station, campaign: { ...campaign(station), cargo: { ...campaign(station).cargo, spares, food: 1e6 } } });
    const reserve = reserveOf(withSpares(60));
    expect(reserve?.shortest).toBe("spares");
    expect(reserve?.orbits).toBeCloseTo(60 / ((pieces * SERVICE_SPARES) / 30), 6);
    // Without extinguishers, the fires to come leave no reserve at all.
    const none: Station = { ...withSpares(60), campaign: { ...campaign(withSpares(60)), cargo: { ...campaign(withSpares(60)).cargo, extinguishers: 0 } } };
    expect(reserveOf(none)).toMatchObject({ orbits: 0, shortest: "extinguishers", level: "red" });
    // Short of food, food is what runs out.
    const hungry: Station = { ...station, campaign: { ...campaign(station), cargo: { ...campaign(station).cargo, food: 1 } } };
    expect(reserveOf(hungry)).toMatchObject({ shortest: "food", level: "red" });
  });
});
