// Rewards in kind (#148): supplies, launch credit, a crew member, a Prototype
// and a whole module (BEAM), chosen in place of a contract's money.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  CONTRACT_TEMPLATES,
  capabilityOf,
  contractById,
  createCampaign,
  DOCKING_TICKS,
  moduleWaitsOf,
  checkPlacement,
  dockingSpots,
  EQUIPMENT_TYPES,
  generateContract,
  HOSTING,
  launchWindowsAfter,
  loadStation,
  REWARDS_IN_KIND,
  saveStation,
  TICKS_PER_ORBIT,
  type CommandResult,
  type Contract,
  type RewardChoice,
  type Sponsor,
  type Station,
} from "./index";

const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}: ${result.message}`);
  return result.station;
};
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const newsOf = (station: Station) => campaign(station).news.map((n) => n.text).join("\n");

/** Somewhere a waiting module could be placed: by its module port, next to the station. */
function berth(station: Station, type: Station["modules"][number]["type"]) {
  for (let x = -6; x <= 6; x++)
    for (let y = -6; y <= 6; y++)
      for (const rotation of [0, 90, 180, 270] as const) if (checkPlacement(station, { type, position: { x, y }, rotation }).ok) return { position: { x, y }, rotation };
  throw new Error("nowhere to berth");
}

/** A contract the starting station meets, paying $10M or the reward in kind given. */
function paying(inKind: RewardChoice, extra: Partial<Contract> = {}): Contract {
  return {
    ...contractById("sleep-study"),
    id: "reward-test",
    title: "Reward test",
    kind: "commercial",
    holds: [],
    goals: [],
    orbits: 1,
    reward: { money: 10, publicInterest: 0 },
    penalty: { money: 3, publicInterest: 0 },
    rewardChoices: [{ kind: "money", money: 10 }, inKind],
    ...extra,
  };
}

/** The station with this contract accepted at tick 0, choosing reward `choice`. */
function accepted(contract: Contract, choice: number, station: Station = createCampaign(1)): Station {
  const offered = { ...station, campaign: { ...campaign(station), board: [{ offerId: 9, contract }] } };
  return ok(applyCommand(offered, { type: "accept-contract", offerId: 9, reward: choice }));
}

/** Run a contract to its end (holds none, so met). */
const finished = (contract: Contract, choice: number, station?: Station) => advance(accepted(contract, choice, station), contract.orbits * TICKS_PER_ORBIT + 1);

describe("a reward of supplies", () => {
  it("puts food and water in the cargo hold, and no money", () => {
    const start = createCampaign(1);
    const done = finished(paying({ kind: "supplies", ...REWARDS_IN_KIND.supplies }), 1, start);
    const eaten = campaign(advance(accepted(paying({ kind: "money", money: 10 }), 0, start), TICKS_PER_ORBIT + 1));
    expect(campaign(done).cargo.food - eaten.cargo.food).toBeCloseTo(REWARDS_IN_KIND.supplies.food, 6);
    expect(campaign(done).cargo.water - eaten.cargo.water).toBeCloseTo(REWARDS_IN_KIND.supplies.water, 6);
    expect(campaign(done).money).toBe(eaten.money - 10);
    expect(newsOf(done)).toMatch(/40 kg of food and 80 kg of water are in the hold/);
  });
});

describe("any reward in kind (#211)", () => {
  const kinds: RewardChoice[] = [
    { kind: "supplies", ...REWARDS_IN_KIND.supplies },
    { kind: "launch", credit: 40 },
    { kind: "crew" },
    { kind: "prototype", equipment: "roll-out-solar", money: 10 },
    { kind: "module", module: "expandable", money: 10 },
  ];
  it.each(kinds.map((k) => [k.kind, k] as const))("%s leaves the hold's spare parts and extinguishers as they were", (_, inKind) => {
    const start = createCampaign(1);
    const stocked = { ...start, campaign: { ...campaign(start), cargo: { ...campaign(start).cargo, spares: 120, extinguishers: 3 } } };
    const done = finished(paying(inKind), 1, stocked);
    expect(campaign(done).cargo.spares).toBe(120);
    expect(campaign(done).cargo.extinguishers).toBe(3);
  });
});

describe("a launch credit", () => {
  const won = () => finished(paying({ kind: "launch", credit: 40 }), 1);
  const window = (s: Station) => launchWindowsAfter(s.tick, 1)[0] ?? 0;
  const order = (s: Station) =>
    ok(applyCommand(s, { type: "order-launch", vehicle: "light-cargo", window: window(s), manifest: { food: 100, water: 0, equipment: {} } }));

  it("comes off the next launch, up to the vehicle's price", () => {
    const s = won();
    expect(campaign(s).launchCredit).toBe(40);
    const booked = order(s);
    // A $40M light cargo vehicle, all of it off.
    expect(campaign(booked).launchCredit).toBe(0);
    expect(campaign(booked).launches[0]?.credit).toBe(40);
    expect(campaign(s).money - campaign(booked).money).toBeLessThan(40);
  });

  it("is given back if that launch is cancelled", () => {
    const booked = order(won());
    const id = campaign(booked).launches[0]?.id ?? 0;
    const cancelled = ok(applyCommand(booked, { type: "cancel-launch", launchId: id }));
    expect(campaign(cancelled).launchCredit).toBe(40);
  });

  it("survives a save", () => {
    const booked = order(won());
    expect(loadStation(saveStation(booked))).toEqual({ ok: true, station: booked });
  });
});

describe("a crew member as a reward", () => {
  it("joins the next crew launch, in a spare seat", () => {
    const s = finished(paying({ kind: "crew" }), 1);
    expect(campaign(s).crewJoining).toBe(1);
    const at = launchWindowsAfter(s.tick, 1)[0] ?? 0;
    const booked = ok(applyCommand(s, { type: "order-launch", vehicle: "crew-capsule", window: at, manifest: { food: 0, water: 0, equipment: {}, crew: 1 } }));
    const there = advance(booked, at + 2 * TICKS_PER_ORBIT + 1 - booked.tick);
    expect(campaign(there).crewJoining).toBe(0);
    expect(campaign(there).arrivals.at(-1)).toMatchObject({ module: "crew-vehicle", crew: 2 });
    expect(loadStation(saveStation(s))).toEqual({ ok: true, station: s });
  });

  it("counts against the beds when booking crew", () => {
    // 4 beds, 2 crew and 1 joining: only 1 more fits.
    const s = finished(paying({ kind: "crew" }), 1);
    const at = launchWindowsAfter(s.tick, 1)[0] ?? 0;
    const two = applyCommand(s, { type: "order-launch", vehicle: "crew-capsule", window: at, manifest: { food: 0, water: 0, equipment: {}, crew: 2 } });
    expect(two.ok).toBe(false);
  });
});

describe("a Prototype", () => {
  const prototypes = Object.entries(EQUIPMENT_TYPES).filter(([, t]) => "prototype" in t && t.prototype);

  it("can't be ordered on a launch", () => {
    const s = createCampaign(1);
    const at = launchWindowsAfter(0, 1)[0] ?? 0;
    for (const [id] of prototypes) {
      const tried = applyCommand(s, { type: "order-launch", vehicle: "light-cargo", window: at, manifest: { food: 0, water: 0, equipment: { [id]: 1 } } });
      expect(tried.ok).toBe(false);
    }
  });

  it("is offered only by a trusted National or Flagship sponsor, on a demanding payload", () => {
    const template = CONTRACT_TEMPLATES.find((t) => t.id === "prototype-trial");
    if (!template) throw new Error("no prototype-trial template");
    const base = createCampaign(1);
    const offer = (tier: Sponsor["tier"], standing: number) => {
      const cast: Sponsor[] = [{ kind: "company", tier, first: "Test", last: "Co", works: ["host"], rewards: "quality" }];
      const cap = { ...capabilityOf(base), publicInterest: 1000, standing: { "Test Aerospace Co": standing } };
      return generateContract(template, cap, cast, () => 0, 1).rewardChoices;
    };
    expect(offer("national", 1)?.map((r) => r.kind)).toEqual(["money", "prototype"]);
    expect(offer("flagship", 2)?.map((r) => r.kind)).toEqual(["money", "prototype"]);
    expect(offer("local", 2)?.some((r) => r.kind === "prototype") ?? false).toBe(false);
    expect(offer("national", 0)?.some((r) => r.kind === "prototype") ?? false).toBe(false);
  });

  const trial = paying({ kind: "prototype", equipment: "roll-out-solar", money: 10 });

  it("is delivered to the cargo hold after a clean stay", () => {
    const done = finished(trial, 1);
    expect(campaign(done).cargo.equipment["roll-out-solar"]).toBe(1);
    expect(newsOf(done)).toMatch(/roll-out solar array is yours to keep/i);
  });

  it("is kept by the sponsor if a hold ever lapsed: its money is paid instead", () => {
    const s = accepted(trial, 1);
    const lapsed = { ...s, campaign: { ...campaign(s), contracts: campaign(s).contracts.map((r) => ({ ...r, lapsed: true as const })) } };
    const done = advance(lapsed, trial.orbits * TICKS_PER_ORBIT + 1);
    expect(campaign(done).cargo.equipment["roll-out-solar"] ?? 0).toBe(0);
    expect(campaign(done).money - campaign(lapsed).money).toBeGreaterThanOrEqual(10);
    expect(newsOf(done)).toMatch(/wasn't clean/);
  });
});

describe("the BEAM story contract", () => {
  const beam = contractById("beam-test");

  it("offers the money or the Expandable module, and runs as a Host contract", () => {
    expect(beam.rewardChoices?.map((r) => r.kind)).toEqual(["money", "module"]);
    expect(beam.host).toEqual({ kind: "payload", stay: 6 });
    expect(beam.orbits).toBe(6 + HOSTING.slackOrbits);
  });

  it("hosted on the starting station and met, leaves its payload behind as the Expandable module", () => {
    const s = accepted(beam, 1);
    const waiting = advance(s, (campaign(s).contracts[0]?.host?.arrives ?? 0) - s.tick);
    const arrival = campaign(waiting).arrivals[0];
    const spot = arrival && dockingSpots(waiting, arrival.id)[0];
    if (!arrival || !spot) throw new Error("no docking port for the payload");
    const docked = advance(ok(applyCommand(waiting, { type: "dock", arrivalId: arrival.id, position: spot.position, rotation: spot.rotation })), DOCKING_TICKS + 1);
    const done = advance(docked, 6 * TICKS_PER_ORBIT + 1);
    expect(campaign(done).outcomes.at(-1)).toMatchObject({ title: beam.title, met: true, money: 0 });
    expect(campaign(done).arrivals.at(-1)).toMatchObject({ module: "expandable", reberth: true });
  });

  /** BEAM chosen, met cleanly: the module waits in the dock queue to be re-berthed. */
  function kept(developed: string[] = []): Station {
    const start = createCampaign(1);
    const s = { ...start, campaign: { ...campaign(start), developed: [...campaign(start).developed, ...developed] as never } };
    const won = paying({ kind: "module", module: "expandable", money: 10 });
    return finished(won, 1, s);
  }

  it("is kept after a clean stay, waiting to be re-berthed", () => {
    const s = kept();
    expect(campaign(s).arrivals.at(-1)).toMatchObject({ module: "expandable", reberth: true });
    expect(newsOf(s)).toMatch(/re-berth it at a module port with the robotic arm/);
    expect(loadStation(saveStation(s))).toEqual({ ok: true, station: s });
  });

  it("can't be re-berthed without the robotic arm, and waits", () => {
    const s = kept();
    const arrival = campaign(s).arrivals.at(-1);
    if (!arrival) throw new Error("nothing waiting");
    const spot = berth(s, arrival.module);
    const tried = applyCommand(s, { type: "dock", arrivalId: arrival.id, position: spot.position, rotation: spot.rotation });
    expect(tried).toMatchObject({ ok: false, reason: "no-arm" });
  });

  it("re-berths with the robotic arm, more slowly than a spacecraft docks", () => {
    const s = kept(["robotic-arm"]);
    const arrival = campaign(s).arrivals.at(-1);
    if (!arrival) throw new Error("nothing waiting");
    const spot = berth(s, arrival.module);
    const docking = ok(applyCommand(s, { type: "dock", arrivalId: arrival.id, position: spot.position, rotation: spot.rotation }));
    const module = docking.modules.find((m) => m.type === "expandable");
    const until = module?.attachment?.stage === "docking" ? module.attachment.until : 0;
    expect(until - docking.tick).toBeGreaterThan(DOCKING_TICKS);
    // Its progress runs from 0 to 100% over the slower re-berth (#223).
    const progress = (s: Station) => moduleWaitsOf(s).find((w) => w.moduleId === module?.id)?.progress;
    expect(progress(docking)).toBe(0);
    expect(progress({ ...docking, tick: docking.tick + (until - docking.tick) / 2 })).toBeCloseTo(0.5);
    expect(loadStation(saveStation(docking))).toEqual({ ok: true, station: docking });
  });
});
