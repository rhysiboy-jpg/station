// The clock keeps going when its thread fails (#316): it moves to the page, from the station last shown.
import { describe, expect, it } from "vitest";
import { advance, createStation, TICKS_PER_SECOND_AT_1X, type Station } from "../sim";
import { simThread, type ClockTrouble, type ToSim, type WorkerLike } from "./simThread";

/** A stand-in worker: keeps what it's sent, and answers when told to. */
function fakeWorker() {
  const sent: ToSim[] = [];
  let ended = false;
  const worker: WorkerLike = { onmessage: null, onerror: null, onmessageerror: null, postMessage: (m: ToSim) => void sent.push(m), terminate: () => void (ended = true) };
  return {
    worker,
    sent,
    ended: () => ended,
    ran: (station: Station, generation: number) => worker.onmessage?.call({} as Worker, { data: { type: "ran", station, generation, ran: 1, stopped: null, held: false, failure: {}, power: {} } } as MessageEvent),
    fail: () => worker.onerror?.call({} as Worker, { preventDefault() {}, message: "broken" } as ErrorEvent),
  };
}
/** Long enough for one tick at 1×. */
const TICK_MS = 1000 / TICKS_PER_SECOND_AT_1X;

describe("the clock when its thread fails (#316)", () => {
  it("carries on from the last station shown, at the same speed, and says so once", () => {
    const f = fakeWorker();
    const shown: Station[] = [];
    const troubles: ClockTrouble[] = [];
    const sim = simThread(createStation(), (r) => shown.push(r.station), (what) => troubles.push(what), () => f.worker);
    expect(sim.where).toBe("worker");
    sim.setSpeed(1, false);
    const at5 = advance(createStation(), 5);
    f.ran(at5, 0);
    // On the worker, a frame runs nothing.
    sim.frame(TICK_MS);
    expect(shown).toHaveLength(1);

    f.fail();
    f.fail();
    expect(troubles).toEqual(["worker"]);
    expect(f.ended()).toBe(true);
    expect(sim.where).toBe("page");
    sim.frame(TICK_MS);
    expect(shown.at(-1)).toEqual(advance(at5, 1));
    // A command's station is carried on from, as before.
    const other = advance(createStation(), 50);
    sim.adopt(other);
    sim.frame(TICK_MS);
    expect(shown.at(-1)?.tick).toBe(other.tick + 1);
  });

  it("stops when a tick fails on the page too, saying so once, until the speed is set again", () => {
    const troubles: ClockTrouble[] = [];
    const sim = simThread(createStation(), () => {}, (what) => troubles.push(what), () => undefined);
    sim.adopt({ ...createStation(), modules: null as unknown as Station["modules"] });
    sim.setSpeed(1, false);
    for (let i = 0; i < 5; i++) sim.frame(TICK_MS);
    expect(troubles).toEqual(["clock"]);
    sim.setSpeed(1, false);
    for (let i = 0; i < 5; i++) sim.frame(TICK_MS);
    expect(troubles).toEqual(["clock", "clock"]);
  });
});
