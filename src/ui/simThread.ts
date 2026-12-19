// The page's side of the simulation's thread (#263). The clock runs on a Web
// Worker (sim.worker.ts) when the browser has one, and on the page, within
// each frame's time budget (#188), when it doesn't. Either way the page sees
// the same thing: stations handed back as ticks run.
import type { FailureReport, Station } from "../sim";
import { FRAME_BUDGET_MS } from "./frameBudget";
import { simCore, type Ran } from "./simCore";

export type ToSim = { type: "adopt"; station: Station; generation: number } | { type: "speed"; speed: number; skipping: boolean };
/**
 * A run of ticks, with the station's warnings worked out on the worker (the
 * next tick needs them anyway), so the page can draw the station without
 * working out its readings every frame.
 */
export type FromSim = { type: "ran"; failure: FailureReport } & Ran;

export interface SimThread {
  /** Where the clock runs. */
  readonly where: "worker" | "page";
  /** Carry on from this station: a command was applied to it, or it was loaded. Stations from before it are ignored. */
  adopt(station: Station): void;
  /** Speed in multiples of 1× (0 is paused), and whether a skip is under way. Also releases a hold after a stop. */
  setSpeed(speed: number, skipping: boolean): void;
  /** Each frame: on the page, runs the ticks owed; on a worker, nothing. */
  frame(elapsedMs: number): void;
}

/** `ran` gets every run of ticks that follows on from the station last adopted, in order, with its warnings when worked out already. */
export function simThread(start: Station, ran: (r: Ran, failure?: FailureReport) => void, useWorker = typeof Worker !== "undefined"): SimThread {
  let generation = 0;
  let worker: Worker | undefined;
  if (useWorker) {
    try {
      worker = new Worker(new URL("./sim.worker.ts", import.meta.url), { type: "module" });
    } catch {
      worker = undefined;
    }
  }

  if (worker) {
    const w = worker;
    const send = (m: ToSim) => w.postMessage(m);
    w.onmessage = (e: MessageEvent<FromSim>) => {
      if (e.data.generation === generation) ran(e.data, e.data.failure);
    };
    send({ type: "adopt", station: start, generation });
    return {
      where: "worker",
      adopt(station) {
        send({ type: "adopt", station, generation: ++generation });
      },
      setSpeed(speed, skipping) {
        send({ type: "speed", speed, skipping });
      },
      frame() {},
    };
  }

  const core = simCore(start);
  return {
    where: "page",
    adopt(station) {
      core.adopt(station, ++generation);
    },
    setSpeed(speed, skipping) {
      core.setSpeed(speed, skipping);
    },
    frame(elapsedMs) {
      const r = core.run(elapsedMs, FRAME_BUDGET_MS);
      if (r) ran(r);
    },
  };
}
