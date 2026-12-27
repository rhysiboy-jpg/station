// Coming and going by spacecraft (#388): out through its port one at a time, back to it before it leaves, and Visitors
// looking round the module they're docked to.
import { describe, expect, it } from "vitest";
import { advance, connectionsOf, createCampaign, DOCKING_TICKS, dockingSpots, hatchKey, leavingSoon, stationReadings, withFire, type Station } from "../sim";
import { crewScene, isVisitor } from "./crewLook";
import { settledCrew } from "./crewMotion";
import { change, following, headcounts, run, watch } from "./crewMotion.testkit";
import { CELL, edgeFrame, hullBounds } from "./geometry";
import { doorwaysOf } from "./crewWays";

const [HUB, HABITAT, OLD] = [1, 3, 5];
const start = createCampaign(1);
/** A second crew spacecraft docked at the hub, with this many crew, or a sponsor's Visitors. */
function withCraft(aboard: { crew?: number; visitors?: number }, station: Station = start): { s: Station; craft: number } {
  const c = station.campaign!;
  const waiting: Station = { ...station, campaign: { ...c, arrivals: [{ id: 1, module: "crew-vehicle", ...aboard, ...(aboard.visitors ? { hostFor: 77 } : {}) }] } };
  const spot = dockingSpots(waiting, 1)[0]!;
  const docked = advance(run(waiting, { type: "dock", arrivalId: 1, position: spot.position, rotation: spot.rotation }), DOCKING_TICKS + 1);
  return { s: docked, craft: docked.modules.find((m) => m.type === "crew-vehicle" && m.id !== OLD)!.id };
}
/** This station as a rotation is about to send two home in the old spacecraft, `ticks` from now. */
function handover(ticks: number): { s: Station; craft: number } {
  const { s, craft } = withCraft({ crew: 2 });
  return { s: { ...s, campaign: { ...s.campaign!, decisions: [{ id: 1, newVehicleId: craft, rotation: { crew: 2, handoverUntil: s.tick + ticks, leaving: OLD } }] } }, craft };
}
const portOf = (s: Station, craft: number) => doorwaysOf(s).get(craft)![0]!.at;
const next = (s: Station): Station => ({ ...s, tick: s.tick + 1 });

describe("new crew", () => {
  it("come out of their spacecraft through its port, one at a time", () => {
    const { s, craft } = withCraft({ crew: 3 });
    const out = change(change(s, craft, { crew: 0 }), HUB, { crew: 3 });
    const moved: Station = next({ ...out, campaign: { ...out.campaign!, members: out.campaign!.members.map((p) => (p.moduleId === craft ? { ...p, moduleId: HUB } : p)) } });
    for (const speed of [1, 10]) {
      const motion = following(s);
      const before = new Set(motion.bodies(false).map((b) => b.id));
      motion.follow(moved, false);
      const port = portOf(s, craft);
      const first = new Map<number, number>();
      watch(motion, speed === 1 ? 20 : 3.5, speed, (bodies, at) => {
        for (const b of bodies)
          if (b.alpha > 0 && !before.has(b.id) && !first.has(b.id)) {
            first.set(b.id, at);
            expect(Math.hypot(b.x - port.x, b.y - port.y)).toBeLessThan(8);
          }
      });
      const times = [...first.values()].sort((a, b) => a - b);
      expect(times).toHaveLength(3);
      if (speed === 1) for (const i of [1, 2]) expect(times[i]! - times[i - 1]!).toBeGreaterThan(1.4);
      expect(new Set(times).size).toBe(3);
      expect(motion.whereabouts()).toMatchObject({ inside: headcounts(moved), outside: 0 });
    }
  });

  it("still come out of it if they're sent somewhere else while they wait their turn", () => {
    const { s, craft } = withCraft({ crew: 3 });
    const to = (id: number) => {
      const out = change(change(s, craft, { crew: 0 }), id, { crew: (s.modules.find((m) => m.id === id)?.crew ?? 0) + 3 });
      return next({ ...out, campaign: { ...out.campaign!, members: out.campaign!.members.map((p) => (p.moduleId === craft ? { ...p, moduleId: id } : p)) } });
    };
    const motion = following(s);
    const before = new Set(motion.bodies(false).map((b) => b.id));
    motion.follow(to(HUB), false);
    watch(motion, 0.5);
    motion.follow(next(to(HABITAT)), false);
    const port = portOf(s, craft);
    const seen = new Set<number>();
    watch(motion, 30, 1, (bodies) => {
      for (const b of bodies)
        if (b.alpha > 0 && !before.has(b.id) && !seen.has(b.id)) {
          seen.add(b.id);
          expect(Math.hypot(b.x - port.x, b.y - port.y)).toBeLessThan(14);
        }
    });
    expect(seen.size).toBe(3);
  });
});

describe("crew going home", () => {
  it("are known in advance by the rule that sends them", () => {
    const { s } = handover(150);
    const { crew } = leavingSoon(s, 200);
    const after = advance(s, 151);
    const gone = s.campaign!.members.filter((p) => !after.campaign!.members.some((q) => q.id === p.id)).map((p) => p.id);
    expect(gone).toHaveLength(2);
    expect([...crew.keys()].sort()).toEqual(gone.sort());
    expect(new Set(crew.values())).toEqual(new Set([OLD]));
    expect(leavingSoon(s, 100).crew.size).toBe(0);
  });

  it("float to their spacecraft before it leaves, at 1× and at 10×, while every count stays as it was", () => {
    for (const speed of [1, 10]) {
      let { s } = handover(230);
      const until = s.campaign!.decisions[0]!.rotation!.handoverUntil;
      const motion = following(s);
      const port = portOf(s, OLD);
      const last = new Map<number, number>();
      for (; s.tick < until - 1; ) {
        s = advance(s, speed === 1 ? 1 : Math.min(10, until - 1 - s.tick));
        motion.follow(s, false);
        for (let i = 0; i < 2; i++) motion.pass(0.05, speed, false);
        for (const b of motion.bodies(false)) last.set(b.id, Math.hypot(b.x - port.x, b.y - port.y));
        expect(headcounts(s)[HABITAT]).toBe(2);
      }
      // Both have been to the port and gone aboard; the newcomers are still in their own spacecraft.
      expect([...last.values()].every((d) => d < 6), `${speed}×`).toBe(true);
      expect(motion.bodies(false)).toHaveLength(0);
      expect(stationReadings(s).lifeSupport.crew).toBe(4);
    }
  });

  it("hurry to its port if it goes without them, and fade there", () => {
    const { s } = handover(1);
    const gone = advance(s, 2);
    expect(gone.modules.some((m) => m.id === OLD)).toBe(false);
    // Nobody had set off.
    const early: Station = { ...s, campaign: { ...s.campaign!, decisions: [] } };
    const late = following(early);
    late.follow(gone, false);
    const port = portOf(s, OLD);
    let nearest = Infinity;
    watch(late, 2, 1, (bodies) => {
      for (const b of bodies) nearest = Math.min(nearest, Math.hypot(b.x - port.x, b.y - port.y));
    });
    expect(nearest).toBeLessThan(6);
    expect(late.bodies(false)).toHaveLength(0);
  });
});

describe("Visitors", () => {
  const { s: base, craft } = withCraft({ visitors: 2 });
  /** Its contract, with plenty of its stay left. */
  const hosted = (stayed = 0): Station => {
    const c = base.campaign!;
    const contract = { ...c.board[0]!.contract, orbits: 50, host: { kind: "visitors" as const, stay: 2, visitors: 2 } };
    return { ...base, campaign: { ...c, contracts: [{ id: 77, contract, acceptedTick: base.tick, met: [], host: { arrives: 0, arrived: true, stayed } } as unknown as (typeof c.contracts)[number]] } };
  };
  const s = hosted();
  const out = (x: Station) => crewScene(x).figures.filter(isVisitor);

  it("look around the module they're docked to, and count where they did", () => {
    expect(out(s).length).toBeGreaterThan(0);
    const hub = hullBounds(s.modules.find((m) => m.id === HUB)!);
    for (const f of out(s)) {
      expect([f.moduleId, f.wears]).toEqual([HUB, "civilian"]);
      expect(f.x > hub.left && f.x < hub.left + hub.width && f.y > hub.top && f.y < hub.top + hub.height).toBe(true);
    }
    expect(crewScene(s).crowded).toEqual(crewScene({ ...s, campaign: { ...s.campaign!, contracts: [] } }).crowded);
    const motion = following(s);
    expect(motion.whereabouts().inside).toEqual(headcounts(s));
    expect(motion.visiting()).toBe(out(s).length);
    // The rest are still aboard.
    expect(out(s).length + crewScene(s).hidden.filter((h) => h.who < 0).length).toBe(2);
  });

  it("never take a place from the crew", () => {
    const full = change(s, HUB, { crew: 2 });
    const crew = (x: Station) => crewScene(x).figures.filter((f) => !isVisitor(f) && f.moduleId === HUB).map(({ x: a, y: b, size }) => [a, b, size]);
    expect(crew(full)).toEqual(crew(change(full, craft, { visitors: 0 })));
  });

  it("stay aboard while it's offline, burning, short of air, or behind a closed hatch", () => {
    const joint = connectionsOf(s).find((c) => [c.a.moduleId, c.b.moduleId].includes(craft))!;
    const airless: Station = { ...s, pressure: { ...s.pressure, [HUB]: 20 } };
    for (const [why, x] of Object.entries({ offline: { ...s, offline: [HUB] }, fire: withFire(s, HUB), air: airless, hatch: { ...s, closedHatches: [hatchKey(joint)] } }) as [string, Station][]) expect(out(x), why).toHaveLength(0);
  });

  it("are back aboard before they leave", () => {
    const soon = hosted(2 * 1200 - 190);
    expect(out(soon)).toHaveLength(0);
    const motion = following(s);
    expect(motion.visiting()).toBeGreaterThan(0);
    motion.follow({ ...soon, tick: s.tick + 1 }, false);
    watch(motion, 12);
    expect(motion.bodies(false).filter((b) => b.wears === "civilian")).toHaveLength(0);
  });

  it("aren't in a saved game's picture", () => {
    expect(settledCrew(s).some((b) => b.wears === "civilian")).toBe(false);
  });
});

it("a port is where its spacecraft's hatch is", () => {
  const { s, craft } = withCraft({ crew: 1 });
  const joint = connectionsOf(s).find((c) => [c.a.moduleId, c.b.moduleId].includes(craft))!;
  const f = edgeFrame(joint.a.port);
  expect(Math.hypot(f.x - portOf(s, craft).x, f.y - portOf(s, craft).y)).toBeLessThan(CELL / 4);
});
