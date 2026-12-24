// Host contracts (#147): a sponsor's Visiting payload or Visitors, launched
// free, docked at a port the player picks, judged while they stay, and gone
// when the contract ends, freeing the port.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  campaignOf,
  contractById,
  createCampaign,
  DOCKING_TICKS,
  dockingPortsFreeAt,
  dockingSpots,
  ERAS,
  failureOf,
  freeDockingPorts,
  HOSTING,
  hostArrival,
  lifeSupportOf,
  loadStation,
  runningLimit,
  saveStation,
  stationReadings,
  TICKS_PER_ORBIT,
  type CommandResult,
  type Contract,
  type Hold,
  type Station,
} from "./index";
import { contractCards } from "../ui/contractCards";

const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}: ${result.message}`);
  return result.station;
};
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;

/** A Host contract: its visitors or payload stay `stay` orbits, judged by `holds`. */
function hosting(host: Contract["host"] & object, holds: Hold[]): Contract {
  return {
    ...contractById("sleep-study"),
    id: "host-test",
    work: "host",
    title: "Hosting test",
    holds,
    host,
    orbits: host.stay + HOSTING.slackOrbits,
    reward: { money: 10, publicInterest: 0 },
    penalty: { money: 3, publicInterest: 0 },
  };
}

/** The starting campaign, with this contract accepted at tick 0. */
function accepted(contract: Contract, station: Station = createCampaign(1)): Station {
  const offered = { ...station, campaign: { ...campaign(station), board: [{ offerId: 9, contract }] } };
  return ok(applyCommand(offered, { type: "accept-contract", offerId: 9 }));
}

/** On to the tick its visitors or payload arrive, then docked at the first free port and joined. */
function arrived(station: Station): Station {
  const run = campaign(station).contracts[0];
  return advance(station, (run?.host?.arrives ?? 0) - station.tick);
}
function docked(station: Station): Station {
  const waiting = arrived(station);
  const arrival = campaign(waiting).arrivals[0];
  if (!arrival) throw new Error("nothing arrived");
  const spot = dockingSpots(waiting, arrival.id)[0];
  if (!spot) throw new Error("no free docking port");
  return advance(ok(applyCommand(waiting, { type: "dock", arrivalId: arrival.id, position: spot.position, rotation: spot.rotation })), DOCKING_TICKS + 1);
}

const payload = hosting({ kind: "payload", stay: 2 }, [{ kind: "payloadPowered" }, { kind: "payloadCooler", celsius: 40 }]);

describe("a visiting payload", () => {
  it("is launched free by its sponsor and arrives at the first window after acceptance, plus the transit", () => {
    const start = createCampaign(1);
    const s = accepted(payload, start);
    expect(campaign(s).money).toBe(campaign(start).money);
    expect(campaign(s).launches).toEqual([]);
    expect(campaign(s).contracts[0]?.host).toEqual({ arrives: hostArrival(0), stayed: 0 });
    // The first window is 2 orbits away and the transit 2 more.
    expect(hostArrival(0)).toBe(4 * TICKS_PER_ORBIT);

    const there = arrived(s);
    expect(campaign(there).arrivals).toEqual([{ id: expect.any(Number), module: "payload", hostFor: campaign(s).contracts[0]?.id }]);
    expect(campaign(there).news.at(-1)?.text).toMatch(/payload has arrived for “Hosting test”\. Choose a docking port/);
  });

  it("docks at the port picked, draws power there, and is judged by its holds while it stays", () => {
    const s = docked(accepted(payload));
    const module = s.modules.find((m) => m.type === "payload");
    expect(module).toMatchObject({ position: { x: 1, y: 0 }, hostFor: campaign(s).contracts[0]?.id });
    expect(module?.attachment).toBeUndefined();
    const k = stationReadings(s).campaign?.contracts[0];
    expect(k?.host).toMatchObject({ kind: "payload", state: "staying", stay: 2 });
    expect(k?.holds.map((h) => [h.label, h.met])).toEqual([
      ["The payload powered", true],
      ["The payload below 40 °C", true],
    ]);
    expect(k?.holds[0]?.moduleId).toBe(module?.id);
  });

  it("when its stay is done, is met and paid, then leaves, freeing its port", () => {
    const s = docked(accepted(payload));
    const ports = freeDockingPorts(s);
    const done = advance(s, 2 * TICKS_PER_ORBIT + 1);
    expect(campaign(done).contracts).toEqual([]);
    expect(campaign(done).outcomes.at(-1)).toMatchObject({ title: "Hosting test", met: true, money: 10 });
    expect(done.modules.some((m) => m.type === "payload")).toBe(false);
    expect(freeDockingPorts(done)).toBe(ports + 1);
    expect(campaign(done).news.map((n) => n.text)).toContain("The visiting payload has left, freeing its docking port.");
  });

  it("fails if a payload hold breaks for too long while it's docked, and leaves", () => {
    const hot = hosting({ kind: "payload", stay: 3 }, [{ kind: "payloadCooler", celsius: 5 }]);
    const done = advance(docked(accepted(hot)), TICKS_PER_ORBIT);
    expect(campaign(done).outcomes.at(-1)).toMatchObject({ met: false, reason: '"The payload below 5 °C" broke for too long' });
    expect(done.modules.some((m) => m.type === "payload")).toBe(false);
  });

  it("waiting for a port, lets time run: its holds aren't judged, and it fails at the deadline, leaving the queue", () => {
    const waiting = arrived(accepted(payload));
    expect(stationReadings(waiting).campaign?.contracts[0]?.host?.state).toBe("waiting");
    const end = advance(waiting, (payload.orbits - 4) * TICKS_PER_ORBIT);
    expect(campaign(end).outcomes.at(-1)).toMatchObject({ met: false, reason: "the payload never docked for their stay" });
    expect(campaign(end).arrivals).toEqual([]);
  });

  it("is sent home if the contract is abandoned", () => {
    const s = docked(accepted(payload));
    const id = campaign(s).contracts[0]?.id ?? 0;
    const gone = advance(ok(applyCommand(s, { type: "abandon-contract", contractId: id })), 1);
    expect(gone.modules.some((m) => m.type === "payload")).toBe(false);
  });
});

const OUT_OF_TIME: [string, Contract, string][] = [
  ["a payload", { ...payload, holds: [] }, "the payload's stay wasn't over in time"],
  ["visitors", hosting({ kind: "visitors", stay: 2, visitors: 2 }, []), "the visitors' stay wasn't over in time"],
];

describe("a stay that runs out of time (#321)", () => {
  it.each(OUT_OF_TIME)("says so for %s", (_, contract, why) => {
    const s = docked(accepted(contract));
    const c = campaign(s);
    const late: Station = { ...s, campaign: { ...c, contracts: c.contracts.map((r) => ({ ...r, contract: { ...r.contract, orbits: 0 } })) } };
    expect(campaign(advance(late, 1)).outcomes.at(-1)?.reason).toBe(why);
  });
});

const visitors = (n: number, wish?: Hold) => hosting({ kind: "visitors", stay: 2, visitors: n, ...(wish ? { wish } : {}) }, [{ kind: "housed" }]);

describe("visitors", () => {
  it("arrive in their own spacecraft, which docks as no one's escape vehicle and asks no decision", () => {
    const s = docked(accepted(visitors(2)));
    const spacecraft = s.modules.find((m) => m.hostFor !== undefined);
    expect(spacecraft).toMatchObject({ type: "crew-vehicle", crew: 0, visitors: 2 });
    expect(campaign(s).decisions).toEqual([]);
  });

  it("count for beds, air, food and water, but not as crew: no jobs, and no rise in the contract limit", () => {
    const before = createCampaign(1);
    const s = docked(accepted(visitors(2)));
    const life = lifeSupportOf(s);
    expect(life).toMatchObject({ crew: 2, visitors: 2, beds: 4 });
    expect(stationReadings(s).campaign?.contracts[0]?.holds[0]).toMatchObject({ label: "A bed for everyone aboard", met: true, now: "0 beds spare" });
    expect(runningLimit(s)).toBe(runningLimit(before));
    // Four people eat twice what two do.
    const eaten = (station: Station) => campaign(station).cargo.food - campaign(advance(station, 100)).cargo.food;
    const crewOnly = advance(accepted(visitors(2)), s.tick);
    expect(eaten(s)).toBeCloseTo(2 * eaten(crewOnly), 6);
    // They breathe in their spacecraft, which the station's fans keep fresh.
    const later = advance(s, TICKS_PER_ORBIT);
    const spacecraft = later.modules.find((m) => m.hostFor !== undefined);
    expect(failureOf(later).modules[spacecraft?.id ?? 0]?.level).toBe("ok");
  });

  it("with more visitors than beds, break the bed hold and fail", () => {
    const done = advance(docked(accepted(visitors(4))), TICKS_PER_ORBIT);
    expect(campaign(done).outcomes.at(-1)).toMatchObject({ met: false, reason: '"A bed for everyone aboard" broke for too long' });
    expect(done.modules.some((m) => m.hostFor !== undefined)).toBe(false);
  });

  it("pay a bonus for a wish met at the end of their stay, and go home in their spacecraft", () => {
    const wishing = (wish: Hold) => campaign(advance(docked(accepted(visitors(1, wish))), 2 * TICKS_PER_ORBIT + 1));
    const met = wishing({ kind: "fitted", equipment: "solar-panel", atLeast: 1 });
    expect(met.outcomes.at(-1)).toMatchObject({ met: true, money: 10 + 10 * HOSTING.wishBonus });
    expect(met.news.map((n) => n.text)).toContain("The visitors have gone home in their spacecraft, freeing its docking port.");
    const unmet = wishing({ kind: "racks", atLeast: 1 });
    expect(unmet.outcomes.at(-1)).toMatchObject({ met: true, money: 10 });
  });
});

describe("a Host offer's detail", () => {
  it("shows the payback for visitors needing beds the station hasn't got", () => {
    const base = createCampaign(1);
    const s = { ...base, campaign: { ...campaign(base), board: [{ offerId: 9, contract: visitors(4) }] } };
    const report = campaignOf(s);
    if (!report) throw new Error("not a campaign");
    const detail = contractCards(s, report).cards[0]?.detail;
    // 4 beds, 2 crew: 2 spare of the 4 needed. A habitat costs $90M, launched on a $110M module carrier.
    expect(detail?.needs).toContainEqual({ text: "4 spare beds for the visitors", met: false, payback: "a habitat: $200.0M · pays back in 20 visits" });
    expect(detail?.needs).toContainEqual({ text: "a free docking port for their spacecraft", met: true });
    expect(detail?.host?.[0]).toBe("4 visitors, in their own spacecraft: launched free at the next window, staying 2 orbits once docked.");
  });
});

describe("a save mid-visit", () => {
  it("loads and carries on as if it hadn't been saved", () => {
    for (const s of [arrived(accepted(visitors(2))), advance(docked(accepted(visitors(2))), TICKS_PER_ORBIT)]) {
      const loaded = loadStation(saveStation(s));
      expect(loaded).toEqual({ ok: true, station: s });
      if (!loaded.ok) continue;
      expect(advance(loaded.station, TICKS_PER_ORBIT + 5)).toEqual(advance(s, TICKS_PER_ORBIT + 5));
    }
  });
});

describe("the docking port forecast (#223)", () => {
  it("counts a Host contract's visitors or payload on their way, and frees their port when their stay is done", () => {
    const start = createCampaign(1);
    expect(dockingPortsFreeAt(start, hostArrival(0))).toBe(1);
    const s = accepted(payload, start);
    // On their way: they take the free port when they arrive, not before.
    expect(dockingPortsFreeAt(s, hostArrival(0) - 1)).toBe(1);
    expect(dockingPortsFreeAt(s, hostArrival(0))).toBe(0);
    // Docked: the port comes free once the stay is done.
    const aboard = docked(s);
    const stayed = campaign(aboard).contracts[0]?.host?.stayed ?? 0;
    const leaves = aboard.tick + 2 * TICKS_PER_ORBIT - stayed;
    expect(dockingPortsFreeAt(aboard, leaves - 1)).toBe(0);
    expect(dockingPortsFreeAt(aboard, leaves)).toBe(1);
  });
});

describe("a sponsor's launch while launches are held (#314)", () => {
  const ORBIT = TICKS_PER_ORBIT;
  const visitors = hosting({ kind: "visitors", visitors: 1, stay: 2 }, []);
  const having = (station: Station, some: Partial<NonNullable<Station["campaign"]>>): Station => ({ ...station, campaign: { ...campaign(station), ...some } });
  /** Launches grounded from orbit 1 (its second) until orbit 13. */
  const failing = (station: Station) => having(station, { standDown: { at: ORBIT, length: 12 * ORBIT } });
  const run = (s: Station) => campaign(s).contracts[0] as NonNullable<Station["campaign"]>["contracts"][number];

  it("waits out a stand-down it's accepted in, and the contract runs longer by the same wait", () => {
    const start = having(createCampaign(1), { standDown: { at: 0, length: 12 * ORBIT, began: true } });
    const s = accepted(visitors, start);
    // The window at orbit 2 is lost; the first after launches return is orbit 12.
    expect(run(s).host).toEqual({ arrives: 14 * ORBIT, stayed: 0, heldBy: "stand-down" });
    expect(run(s).contract.orbits).toBe(visitors.orbits + 10);
    expect(JSON.stringify(contractCards(s, campaignOf(s) as NonNullable<ReturnType<typeof campaignOf>>))).toContain("arrive in 14.0 orbits, on the sponsor's launch (late: launches were grounded)");
  });

  it("is said on the offer, before it's accepted: how long its visitors or payload would take", () => {
    const words = (s: Station) => JSON.stringify(contractCards(having(s, { board: [{ offerId: 9, contract: visitors }] }), campaignOf(having(s, { board: [{ offerId: 9, contract: visitors }] })) as NonNullable<ReturnType<typeof campaignOf>>));
    expect(words(createCampaign(1))).toContain("launched free at the next window");
    const held = words(having(createCampaign(1), { standDown: { at: 0, length: 12 * ORBIT, began: true } }));
    expect(held).toContain("Launches are grounded: they'd arrive in about 14 orbits, and the contract runs longer by the wait.");
    expect(held).not.toContain("at the next window");
  });

  it("waits if the stand-down begins before it flies, with news, and says so after a reload", () => {
    const before = accepted(payload, failing(createCampaign(1)));
    expect(run(before).host?.arrives).toBe(4 * ORBIT);
    const s = advance(before, ORBIT + 1);
    // Grounded until orbit 13: the first window after is orbit 14.
    expect(run(s).host).toMatchObject({ arrives: 16 * ORBIT, heldBy: "stand-down" });
    expect(run(s).contract.orbits).toBe(payload.orbits + 12);
    expect(campaign(s).news.map((n) => n.text).join(" ")).toContain("launch for “Hosting test” waits for a later window");
    const loaded = loadStation(saveStation(s));
    expect(loaded.ok && run(loaded.station)).toEqual(run(s));
    // Asked again, it doesn't move again.
    expect(run(advance(s, ORBIT)).host).toEqual(run(s).host);
  });

  it("still arrives if it was in flight", () => {
    const s = having(accepted(payload), { standDown: { at: 3 * ORBIT, length: 12 * ORBIT } });
    const after = advance(s, 3 * ORBIT + 1);
    expect(campaign(after).standDown?.began).toBe(true);
    expect(run(after).host).toEqual({ arrives: 4 * ORBIT, stayed: 0 });
  });

  it("waits out a turn to a new attitude", () => {
    const s = accepted(payload, having(createCampaign(1), { manoeuvreUntil: 2 * ORBIT + 1 }));
    expect(run(s).host).toMatchObject({ arrives: 6 * ORBIT, heldBy: "manoeuvre" });
    expect(run(s).contract.orbits).toBe(payload.orbits + 2);
  });

  it("waits out a supply strike with a payload, but not with visitors", () => {
    const strike = ERAS.deck.find((e) => e.cargoStrike)?.cargoStrike as { fromOrbit: number; orbits: number };
    const at = (3 - strike.fromOrbit) * ORBIT;
    const start = having(createCampaign(1), { late: { since: 0, met: [], sent: [0], eras: { current: { id: "supply-strike", at, until: at + 50 * ORBIT }, next: { id: "launch-boom", at: at + 60 * ORBIT }, drawn: 2 } } });
    expect(run(accepted(payload, start)).host).toMatchObject({ arrives: (4 + strike.orbits) * ORBIT, heldBy: "supply-strike" });
    expect(run(accepted(visitors, start)).host).toEqual({ arrives: 4 * ORBIT, stayed: 0 });
  });
});
