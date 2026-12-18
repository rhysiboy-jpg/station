import { describe, expect, it } from "vitest";
import { applyCommand, createCampaign, createStation, CROSSING, launchWindowsAfter, newCrossing, TICKS_PER_ORBIT, type Command, type Station } from "../sim";
import { runTicks } from "./frameBudget";
import { cantSkip, skipStop } from "./skip";

function run(station: Station, command: Command): Station {
  const result = applyCommand(station, command);
  if (!result.ok) throw new Error(result.message);
  return result.station;
}
const campaign = (s: Station) => s.campaign as NonNullable<Station["campaign"]>;
const withCampaign = (s: Station, change: Partial<NonNullable<Station["campaign"]>>): Station => ({ ...s, campaign: { ...campaign(s), ...change } });

/** Skips from `station` as the game does, frame after frame, until it stops or `limit` ticks pass. */
function skipFrom(station: Station, limit = 20 * TICKS_PER_ORBIT): { station: Station; stopped: string | null } {
  let current = station;
  while (current.tick - station.tick < limit) {
    const step = runTicks(current, 17, Infinity, () => 0, skipStop);
    current = step.station;
    if (step.stopped) return step;
  }
  return { station: current, stopped: null };
}

describe("Skip to next (#205)", () => {
  const start = createCampaign(1);

  it("carries on while nothing needs the player", () => {
    expect(skipStop(start, start)).toBeNull();
  });

  it("stops at the tick a spacecraft arrives", () => {
    const window = launchWindowsAfter(start.tick, 1)[0] as number;
    let s = run(start, { type: "order-launch", vehicle: "light-cargo", window, manifest: { equipment: {}, food: 10, water: 0 } });
    // Offers arriving stop it too; skip again past those, as a player would.
    for (let i = 0; i < 20 && campaign(s).arrivals.length === 0; i++) {
      const before = s;
      const step = skipFrom(s);
      s = step.station;
      expect(step.stopped).not.toBeNull();
      if (campaign(s).arrivals.length > 0) {
        // It stopped on the tick it arrived (chapter 1 also meets a Milestone by it):
        // the tick before, it hadn't, so skipping never runs past it.
        expect(campaign(advanceBack(before, s)).arrivals).toHaveLength(0);
      }
    }
    expect(campaign(s).arrivals).toHaveLength(1);
    expect(skipStop(withCampaign(s, { arrivals: [] }), s)).toBe("A spacecraft arrived");
  });

  it("stops when a new Offer arrives that the station has room for, not a greyed-out one, nor at the Contract limit", () => {
    const offer = campaign(start).board[0];
    if (!offer) throw new Error("no offer");
    const before = withCampaign(start, { board: [] });
    expect(skipStop(before, withCampaign(start, { board: [offer] }))).toBe("A new Offer you can take on");
    expect(skipStop(before, withCampaign(start, { board: [{ ...offer, teaser: true }] }))).toBeNull();
    const full = Array.from({ length: 10 }, (_, i) => ({ id: 100 + i, contract: offer.contract.id }) as unknown as NonNullable<Station["campaign"]>["contracts"][number]);
    expect(skipStop(withCampaign(before, { contracts: full }), withCampaign(start, { board: [offer], contracts: full }))).toBeNull();
  });

  it("stops when a Milestone is met, a Contract ends, or a Decision waits", () => {
    expect(skipStop(start, withCampaign(start, { milestonesMet: [0] }))).toBe("A Milestone was met");
    const taken = run(start, { type: "accept-contract", offerId: campaign(start).board[0]?.offerId ?? -1 });
    expect(skipStop(taken, withCampaign(taken, { contracts: [] }))).toBe("A Contract ended");
    const crew = withCampaign(start, { decisions: [{ id: 1 } as NonNullable<Station["campaign"]>["decisions"][number]] });
    expect(skipStop(start, crew)).toBe("A Decision is waiting");
  });

  it("stops when a Warning turns red, and won't start while one is red or a Decision waits", () => {
    const red = { ...start, redTicks: { 3: 1 } };
    expect(skipStop(start, red)).toMatch(/^A Warning turned red/);
    expect(skipStop(red, { ...red, redTicks: { 3: 2 } })).toBeNull();
    expect(cantSkip(red, 0)).not.toBeNull();
    expect(cantSkip(start, 1)).not.toBeNull();
    expect(cantSkip(start, 0)).toBeNull();
  });

  it("works in the Sandbox, where there's no board", () => {
    const sandbox = createStation();
    expect(skipStop(sandbox, sandbox)).toBeNull();
    expect(skipStop(sandbox, { ...sandbox, redTicks: { 1: 1 } })).not.toBeNull();
  });
});

/** The station a tick before `after`, replayed from `before`. */
function advanceBack(before: Station, after: Station): Station {
  return runTicks(before, after.tick - before.tick - 1, Infinity, () => 0).station;
}

describe("Skip to next stops for what the clock can't run past (#224)", () => {
  const start = createCampaign(1);

  it("stops at the crossing's warning before a pass", () => {
    const at = start.tick + 1 + CROSSING.warningOrbits * TICKS_PER_ORBIT;
    const s = withCampaign(start, { crossing: { ...newCrossing(start.tick), at } });
    expect(skipStop(s, { ...s, tick: s.tick + 1 })).toBe("The debris crossing's next pass is close");
  });

  it("stops when a Launch stand-down begins, and when the Escalation grounds launches", () => {
    const standDown = { at: 0, length: 1000 };
    expect(skipStop(withCampaign(start, { standDown }), withCampaign(start, { standDown: { ...standDown, began: true } }))).toBe("Launches were grounded");
    const escalation = { bloc: "aster" as const, at: 0, length: 1000 };
    expect(skipStop(withCampaign(start, { escalation }), withCampaign(start, { escalation: { ...escalation, began: true } }))).toBe("The Escalation grounded launches");
  });

  it("won't start while a pop-up that must be answered is open", () => {
    expect(cantSkip(start, 0, true)).toBe("A Decision is waiting for an answer.");
    expect(cantSkip(start, 0, false)).toBeNull();
  });
});
