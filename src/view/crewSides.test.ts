// Crew seen from every side (#395): which way they face follows what they're doing, and they roll over smoothly.
import { describe, expect, it } from "vitest";
import { createCampaign, readyMadeStation, type EquipmentTypeId, type Station } from "../sim";
import type { CrewBody } from "./crewMotion";
import { change, following, headcounts, run, watch } from "./crewMotion.testkit";
import { rackCentre } from "./interior";

const HABITAT = 3;
const start = createCampaign(1);
const kit = start.modules.find((m) => m.id === HABITAT)!.slots.map((x, i): EquipmentTypeId | null => (i === 0 ? "exercise-kit" : x));
const four: Station = { ...change(start, HABITAT, { crew: 4, slots: kit }), campaign: { ...start.campaign!, members: [1, 2, 3, 4].map((id) => ({ id, arrived: 0, moduleId: HABITAT })) } };
/** Which way someone's chest faces, as far as it can be seen from above. */
const front = ({ heading, pose }: CrewBody) => ({ x: -Math.sin(heading) * Math.sin(pose.roll), y: Math.cos(heading) * Math.sin(pose.roll) });
const round = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe("crew, seen from every side", () => {
  it("roll from one side to another, and never jump", () => {
    for (const station of [four, readyMadeStation()]) {
      const motion = following(station);
      let last = new Map(motion.bodies(false).map((b) => [b.id, b]));
      const seen = new Set<number>();
      let most = 0;
      watch(motion, 240, 1, (bodies) => {
        for (const b of bodies) {
          most = Math.max(most, round(b.pose.roll, last.get(b.id)!.pose.roll), round(b.pose.turn, last.get(b.id)!.pose.turn));
          seen.add(Math.floor((((b.pose.roll % 6.284) + 6.284) % 6.284) / (Math.PI / 4)));
        }
        last = new Map(bodies.map((b) => [b.id, b]));
      });
      expect(most).toBeLessThan(1);
      expect(seen.size).toBeGreaterThan(5);
      expect(motion.whereabouts().inside).toEqual(headcounts(station));
    }
  });

  it("talk facing each other, two by two, and turn away after", () => {
    const motion = following(four);
    let talked = 0;
    let quiet = 0;
    watch(motion, 400, 1, (bodies) => {
      const pairs = motion.talking();
      for (const [a, b] of pairs) {
        const [p, q] = [a, b].map((id) => bodies.find((x) => x.id === id)!) as [CrewBody, CrewBody];
        for (const [one, other] of [[p, q], [q, p]] as const) {
          const f = front(one);
          const way = Math.hypot(other.x - one.x, other.y - one.y);
          expect((f.x * (other.x - one.x) + f.y * (other.y - one.y)) / way).toBeGreaterThan(0.4);
          expect(way).toBeLessThan(33);
        }
      }
      expect(new Set(pairs.flat()).size).toBe(pairs.length * 2);
      if (pairs.length > 0) talked++;
      else quiet++;
    });
    expect(talked).toBeGreaterThan(100);
    expect(quiet).toBeGreaterThan(100);
  });

  it("exercise with the kit in front of them", () => {
    const motion = following(four);
    const at = rackCentre(four.modules.find((m) => m.id === HABITAT)!, 0);
    let seen = 0;
    watch(motion, 200, 1, (bodies) => {
      if (motion.whereabouts().travelling > 0) return;
      for (const t of motion.turns().filter((x) => x.kind === "exercise")) {
        const b = bodies.find((x) => x.id === t.id)!;
        const f = front(b);
        expect(f.x * (at.x - b.x) + f.y * (at.y - b.y)).toBeGreaterThan(5);
        seen++;
      }
    });
    expect(seen).toBeGreaterThan(20);
  });

  it("work on the outside with the part between them", () => {
    const c = four.campaign!;
    const s = run({ ...four, campaign: { ...c, cargo: { ...c.cargo, equipment: { antenna: 1 } } } }, { type: "queue-install", moduleId: HABITAT, mount: { kind: "hardpoint", index: 0 }, equipment: "antenna" });
    const [a, b] = following(s).bodies(false).filter((x) => x.outside) as [CrewBody, CrewBody];
    for (const [one, other] of [[a, b], [b, a]] as const) expect(front(one).x * (other.x - one.x) + front(one).y * (other.y - one.y)).toBeGreaterThan(5);
  });

  it("hold the same pose while time stands still", () => {
    const motion = following(four);
    watch(motion, 30);
    const before = motion.bodies(true);
    motion.pass(5, 1, true);
    expect(motion.bodies(true).map((b) => b.pose)).toEqual(before.map((b) => b.pose));
  });
});
