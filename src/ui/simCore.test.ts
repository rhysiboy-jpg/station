import { describe, expect, it } from "vitest";
import { advance, applyCommand, createCampaign, createStation, TICKS_PER_SECOND_AT_1X, withFire, withLeak, type Command, type Station } from "../sim";
import { runTicks } from "./frameBudget";
import { ALARM, clockStop, simCore } from "./simCore";
import { skipStop } from "./skip";

function run(station: Station, command: Command): Station {
  const result = applyCommand(station, command);
  if (!result.ok) throw new Error(result.message);
  return result.station;
}

/** Milliseconds for `ticks` ticks at `speed`. */
const msFor = (ticks: number, speed: number) => (ticks * 1000) / (TICKS_PER_SECOND_AT_1X * speed);

describe("the clock on its own thread (#263)", () => {
  it("runs the ticks owed at its speed, and none while paused", () => {
    const s = createStation();
    const core = simCore(s);
    expect(core.run(1000, Infinity)).toBeNull();
    core.setSpeed(10, false);
    const r = core.run(msFor(20, 10), Infinity, () => 0);
    expect(r?.ran).toBe(20);
    expect(r?.station).toEqual(advance(s, 20));
    core.setSpeed(0, false);
    expect(core.run(1000, Infinity)).toBeNull();
  });

  it("comes to the same station however the time is sliced", () => {
    const s = createCampaign(3);
    const core = simCore(s);
    core.setSpeed(3, false);
    for (const ms of [40, 7, 130, 1, 200]) core.run(ms, Infinity, () => 0);
    const ticks = core.station().tick - s.tick;
    expect(ticks).toBeGreaterThan(0);
    expect(core.station()).toEqual(advance(s, ticks));
  });

  it("carries on from an adopted station, dropping the ticks it had run past it", () => {
    const s = createCampaign(3);
    const core = simCore(s);
    core.setSpeed(10, false);
    core.run(msFor(15, 10), Infinity, () => 0);
    // The page shows the station 10 ticks in, and applies a command to it.
    const shown = advance(s, 10);
    const offer = shown.campaign?.board.find((o) => !o.teaser);
    if (!offer) throw new Error("no offer");
    const accepted = run(shown, { type: "accept-contract", offerId: offer.offerId });
    core.adopt(accepted, 1);
    const r = core.run(msFor(5, 10), Infinity, () => 0);
    expect(r?.generation).toBe(1);
    expect(r?.station).toEqual(advance(accepted, 5));
  });

  it("gives the same station from the same save and commands as running them in turn", () => {
    const s = createCampaign(5);
    const core = simCore(s);
    core.setSpeed(10, false);
    let direct = s;
    let generation = 0;
    for (let step = 0; step < 4; step++) {
      core.run(msFor(7, 10), Infinity, () => 0);
      direct = advance(direct, 7);
      expect(core.station()).toEqual(direct);
      const offer = direct.campaign?.board.find((o) => !o.teaser);
      if (offer && (direct.campaign?.contracts.length ?? 0) < 1) {
        direct = run(direct, { type: "accept-contract", offerId: offer.offerId });
        core.adopt(direct, ++generation);
      }
    }
  });

  it("stops a skip at the same tick as before, and waits to be told the speed again", () => {
    const s = createCampaign(1);
    const core = simCore(s);
    core.setSpeed(100, true);
    let r = core.run(msFor(25, 100), Infinity, () => 0);
    let guard = 0;
    while (r && !r.held && guard++ < 1000) r = core.run(msFor(25, 100), Infinity, () => 0);
    expect(r?.held).toBe(true);
    const stopped = r?.stopped;
    expect(stopped).toBeTruthy();
    // The same stop as the page's own loop found before (#205).
    let page = s;
    let pageStop: string | null = null;
    while (pageStop === null) {
      const step = runTicks(page, 25, Infinity, () => 0, skipStop);
      page = step.station;
      pageStop = step.stopped;
    }
    expect(core.station()).toEqual(page);
    expect(stopped).toBe(pageStop);
    // Held: nothing runs until the speed comes again.
    expect(core.run(1000, Infinity, () => 0)).toBeNull();
    core.setSpeed(1, false);
    expect(core.run(msFor(1, 1), Infinity, () => 0)?.ran).toBe(1);
  });

  it("stops for an alarm only when it changes the speed (#164)", () => {
    const s = createCampaign(1);
    const fire = withFire(s, 3);
    const leak = withLeak(s, 4, "small");
    expect(clockStop(s, fire, 1, false)).toBe(ALARM);
    expect(clockStop(s, leak, 10, false)).toBe(ALARM);
    // A leak at 1× doesn't change the speed, so the clock carries on.
    expect(clockStop(s, leak, 1, false)).toBeNull();
    expect(clockStop(s, s, 10, false)).toBeNull();
    // While skipping, the skip's own stop says why.
    expect(clockStop(s, fire, 100, true)).toBe("A fire broke out");
  });
});
