// The Harvester (#238, rule R21): once developed, it arrives every 6 orbits
// with water and ore, waits an orbit for a docking port, and leaves.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  CARGO_SHIP,
  createCampaign,
  DOCKING_TICKS,
  dockingPortsFreeAt,
  dockingSpots,
  HARVESTER,
  harvesterReading,
  loadStation,
  saveStation,
  TICKS_PER_ORBIT,
  type Station,
} from "./index";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const EVERY = HARVESTER.everyOrbits * TICKS_PER_ORBIT;
const news = (s: Station) => campaign(s).news.map((n) => n.text);

/** Chapter 6 with the Harvester just developed. */
function developed(): Station {
  const s = createCampaign(1);
  return { ...s, campaign: { ...campaign(s), chapter: 6, developed: [...campaign(s).developed, "harvester"] } };
}

/** The Harvester waiting for a port, its first visit. */
const arrived = (): Station => advance(developed(), EVERY + 1);

describe("the Harvester (#238)", () => {
  it("comes only once developed", () => {
    const s = createCampaign(1);
    expect(campaign(advance({ ...s, campaign: { ...campaign(s), chapter: 6 } }, EVERY + 1)).harvester).toBeUndefined();
  });

  it("arrives 6 orbits after it's developed, with water and ore, and says so", () => {
    const s = arrived();
    const a = campaign(s).arrivals.find((x) => x.harvester);
    expect(a).toMatchObject({ module: "cargo-ship", cargo: { water: HARVESTER.water, ore: HARVESTER.ore, food: 0 } });
    expect(news(s).some((t) => t.startsWith("The Harvester has arrived"))).toBe(true);
    expect(harvesterReading(s)).toMatchObject({ delivered: 0, portsFree: 1 });
    expect(harvesterReading(s)?.waitingOrbits).toBeGreaterThan(0.9);
    expect(harvesterReading(s)?.nextInOrbits).toBeCloseTo(HARVESTER.everyOrbits, 0);
  });

  it("takes a port in the docking port forecast from when it's due (#315)", () => {
    const s = advance(developed(), 1);
    const due = campaign(s).harvester?.nextAt as number;
    expect(dockingPortsFreeAt(s, due - 1)).toBe(1);
    expect(dockingPortsFreeAt(s, due)).toBe(0);
  });

  it("docked, puts its water and ore in the hold, counts a delivery, meets the milestone, and leaves", () => {
    const s = arrived();
    const a = campaign(s).arrivals.find((x) => x.harvester);
    const spot = dockingSpots(s, a?.id ?? 0)[0];
    if (!spot) throw new Error("no free port");
    const r = applyCommand(s, { type: "dock", arrivalId: a?.id ?? 0, position: spot.position, rotation: spot.rotation });
    if (!r.ok) throw new Error(r.message);
    const docked = advance(r.station, DOCKING_TICKS);
    expect(campaign(docked).cargo.ore).toBe(HARVESTER.ore);
    expect(campaign(docked).harvester?.delivered).toBe(1);
    expect(campaign(docked).milestonesMet).toContain(1);
    expect(news(docked).some((t) => t.startsWith("The Harvester has docked"))).toBe(true);
    const gone = advance(docked, CARGO_SHIP.leaveTicks + 1);
    expect(gone.modules.some((m) => m.type === "cargo-ship")).toBe(false);
    expect(news(gone).some((t) => t.startsWith("The Harvester has left"))).toBe(true);
  });

  it("left waiting an orbit, leaves with its cargo, and comes again on schedule", () => {
    const s = advance(arrived(), HARVESTER.waitOrbits * TICKS_PER_ORBIT);
    expect(campaign(s).arrivals.some((x) => x.harvester)).toBe(false);
    expect(campaign(s).cargo.ore ?? 0).toBe(0);
    expect(news(s).some((t) => t.startsWith("The Harvester gave up waiting"))).toBe(true);
    const again = advance(s, EVERY - HARVESTER.waitOrbits * TICKS_PER_ORBIT);
    expect(campaign(again).arrivals.some((x) => x.harvester)).toBe(true);
  });

  it("keeps its schedule, a waiting visit and the hold's ore in saves", () => {
    const s = arrived();
    const withOre = { ...s, campaign: { ...campaign(s), cargo: { ...campaign(s).cargo, ore: 12 } } };
    const back = loadStation(saveStation(withOre));
    if (!back.ok) throw new Error(back.message);
    expect(campaign(back.station).harvester).toEqual(campaign(s).harvester);
    expect(campaign(back.station).arrivals).toEqual(campaign(s).arrivals);
    expect(campaign(back.station).cargo.ore).toBe(12);
  });
});
