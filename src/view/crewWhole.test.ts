// The crew's movement as a whole (#391): real stations being played, at every speed, with nobody stuck, lost, doubled or
// jolted. The rules of each kind of movement have tests of their own.
import { describe, expect, it } from "vitest";
import { loadFixture } from "../../bench/stations";
import { advance, createCampaign, type Station } from "../sim";
import { decide5, decideFree } from "../sim/campaignWinnable.testkit";
import { crewScene } from "./crewLook";
import { createCrewMotion, type CrewBody } from "./crewMotion";
import { change, following, watch } from "./crewMotion.testkit";

/** How far apart two angles are, whichever way round. */
const apart = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const shown = (s: Station): Record<number, number> => {
  const counts: Record<number, number> = {};
  for (const f of crewScene(s).figures) if (!f.outside && (f.who ?? 0) >= 0) counts[f.moduleId] = (counts[f.moduleId] ?? 0) + 1;
  return counts;
};

/** Plays a station for this many seconds, looking at everyone twenty times a second. */
function play(from: Station, player: (s: Station) => Station, speed: number, seconds: number): { trips: number; faults: string[] } {
  const faults: string[] = [];
  const check = (fine: boolean, fault: string): void => void (fine || faults.push(`${fault} at ${at}`));
  let at = "";
  let s = from;
  let decides = s.tick;
  let owed = 0;
  /** For how long somebody hasn't been where the station says. */
  let away = 0;
  let trips = 0;
  let travelling = 0;
  let before = new Map<number, CrewBody>();
  const motion = createCrewMotion();
  for (let i = 0; i < seconds * 20; i++) {
    for (owed += speed / 2; owed >= 1; owed--) {
      if (s.tick >= decides) [s, decides] = [player(s), s.tick + 120];
      s = advance(s, 1);
    }
    motion.follow(s, false);
    motion.pass(0.05, speed, false);
    const bodies = motion.bodies(false);
    at = `${i / 20} s, tick ${s.tick}`;
    const now = motion.whereabouts();
    if (now.travelling > travelling) trips++;
    travelling = now.travelling;
    // Nobody lost, for longer than it takes to get there.
    if (i % 10 === 0) {
      away = JSON.stringify(shown(s)) === JSON.stringify(now.inside) ? 0 : away + 0.5;
      check(away < (speed === 1 ? 60 : 8), "lost");
    }
    // Nobody doubled.
    check(motion.bodies(false, true).length <= s.modules.reduce((n, m) => n + m.crew, 0) + (away > 0 ? 2 : 0), "doubled");
    for (const b of bodies) {
      check(Number.isFinite(b.x + b.y + b.heading + b.size + b.alpha + b.pose.roll), "nowhere");
      const was = before.get(b.id);
      // At 1×, nobody jumps, spins or flips over from one look to the next.
      if (speed > 1 || !was || was.alpha < 0.35 || b.alpha < 0.35) continue;
      check(Math.hypot(b.x - was.x, b.y - was.y) < 4.5, "jumped");
      check(apart(b.heading, was.heading) < 0.6, "spun");
      check(apart(b.pose.roll, was.pose.roll) < 0.5, "flipped");
    }
    before = new Map(bodies.map((b) => [b.id, b]));
  }
  return { trips, faults };
}

describe("crew on a station being played (#391)", () => {
  for (const [speed, seconds] of [[1, 120], [3, 40], [10, 25]] as const) {
    it(`are never lost, doubled or jolted late in the campaign, at ${speed}×`, () => {
      const { trips, faults } = play(loadFixture("chapter5.json"), decide5, speed, seconds);
      expect(faults).toEqual([]);
      expect(trips).toBeGreaterThan(2);
    });
    it(`nor in Free play, at ${speed}×`, () => {
      const { trips, faults } = play(loadFixture("freeplay.json"), decideFree, speed, seconds);
      expect(faults).toEqual([]);
      expect(trips).toBeGreaterThan(2);
    });
    it(`nor on a station of 100 modules, at ${speed}×`, () => {
      const { trips, faults } = play(loadFixture("sandbox100.json"), (s) => s, speed, speed === 10 ? 5 : 15);
      expect(faults).toEqual([]);
      expect(trips).toBeGreaterThan(0);
    });
  }
});

describe("crew with nowhere else to float to (#391)", () => {
  // The starting campaign: habitat 3, life support 4.
  const alone = change(change(createCampaign(1), 3, { crew: 0 }), 4, { crew: 1 });
  const s = { ...alone, campaign: { ...alone.campaign!, members: [{ ...alone.campaign!.members[0]!, moduleId: 4 }] } };

  it("turn and settle another way every so often, slowly, without leaving their place", () => {
    const motion = following(s);
    const start = motion.bodies(false)[0]!;
    const headings = new Set<number>();
    let last = start;
    watch(motion, 90, 1, ([b]) => {
      expect(Math.hypot(b!.x - last.x, b!.y - last.y)).toBeLessThan(1.5);
      expect(apart(b!.heading, last.heading)).toBeLessThan(0.1);
      headings.add(Math.round(b!.heading * 2));
      last = b!;
    });
    expect(headings.size).toBeGreaterThan(1);
    expect(motion.whereabouts()).toEqual({ inside: { 4: 1 }, outside: 0, travelling: 0 });
  });

  it("are there at once when time was skipped, and hold still with reduced motion", () => {
    const motion = createCrewMotion();
    motion.follow(s, true);
    const before = motion.bodies(true);
    motion.pass(60, 1, true);
    expect(motion.bodies(true)).toEqual(before);
  });
});
