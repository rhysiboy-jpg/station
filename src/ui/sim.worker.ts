// The simulation's own thread (#263): the clock (simCore.ts) runs here, so
// drawing never waits on it. The page sends stations to carry on from and the
// speed; this sends the station back after each run of ticks.
import { createStation, stationReadings } from "../sim";
import type { FromSim, ToSim } from "./simThread";
import { simCore, type Ran } from "./simCore";

/** Ticks run in slices this long, so messages from the page are read between them. */
const SLICE_MS = 12;
/** Ticks run are sent to the page at most this often (about a frame), or at once when the clock stops. */
const POST_MS = 16;
/** How long to wait before looking again while paused or held. */
const IDLE_MS = 16;

const core = simCore(createStation());
let last = performance.now();

self.onmessage = (e: MessageEvent<ToSim>) => {
  const m = e.data;
  if (m.type === "adopt") core.adopt(m.station, m.generation, m.unplayed);
  else core.setSpeed(m.speed, m.skipping);
};

// A message to ourselves comes back sooner than a zero timeout, which browsers stretch to 4 ms.
const channel = new MessageChannel();
channel.port1.onmessage = loop;

/** Ticks run since the last post, sent on together: working out what's failing costs nearly a tick on a big station. */
let pending: Ran | null = null;
let posted = performance.now();

function post(now: number): void {
  if (!pending) return;
  const { failure, power } = stationReadings(pending.station);
  const out: FromSim = { type: "ran", ...pending, failure, power };
  self.postMessage(out);
  pending = null;
  posted = now;
}

function loop(): void {
  const now = performance.now();
  // A station handed over since drops the ticks run past the one before it.
  if (pending && pending.generation !== core.generation()) pending = null;
  const ran = core.run(now - last, SLICE_MS);
  last = now;
  if (ran) {
    pending = pending ? { ...ran, ran: pending.ran + ran.ran } : ran;
    if (ran.held || performance.now() - posted >= POST_MS) post(performance.now());
    channel.port2.postMessage(null);
  } else {
    post(now);
    setTimeout(loop, IDLE_MS);
  }
}
loop();
