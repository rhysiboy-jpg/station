// The page's side of the simulation's thread (#263). The clock runs on a Web
// Worker (sim.worker.ts) when the browser has one, and on the page, within
// each frame's time budget (#188), when it doesn't or when the worker fails
// (#316). Either way the page sees
// the same thing: stations handed back as ticks run.
import type { FailureReport, Station } from "../sim";
import { FRAME_BUDGET_MS } from "./frameBudget";
import { simCore, type Ran, type SimCore } from "./simCore";

export type ToSim = { type: "adopt"; station: Station; generation: number } | { type: "speed"; speed: number; skipping: boolean };
/**
 * A run of ticks, with the station's warnings worked out on the worker (the
 * next tick needs them anyway), so the page can draw the station without
 * working out its readings every frame.
 */
export type FromSim = { type: "ran"; failure: FailureReport } & Ran;

export interface SimThread {
  /** Where the clock runs now: it moves to the page if its worker fails. */
  readonly where: "worker" | "page";
  /** Carry on from this station: a command was applied to it, or it was loaded. Stations from before it are ignored. */
  adopt(station: Station): void;
  /** Speed in multiples of 1× (0 is paused), and whether a skip is under way. Also releases a hold after a stop. */
  setSpeed(speed: number, skipping: boolean): void;
  /** Each frame: on the page, runs the ticks owed; on a worker, nothing. */
  frame(elapsedMs: number): void;
}

/**
 * Something the clock couldn't do (#316). "worker": its thread failed, or never loaded, and the clock carries on
 * here on the page. "clock": a tick failed on the page, so it has stopped until the speed is set again.
 */
export type ClockTrouble = "worker" | "clock";

/** What simThread needs of a Worker, so tests can stand one in. */
export type WorkerLike = Pick<Worker, "postMessage" | "terminate"> & { onmessage: Worker["onmessage"]; onerror: Worker["onerror"]; onmessageerror: Worker["onmessageerror"] };

function browserWorker(): WorkerLike | undefined {
  if (typeof Worker === "undefined") return undefined;
  try {
    return new Worker(new URL("./sim.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return undefined;
  }
}

/**
 * `ran` gets every run of ticks that follows on from the station last adopted, in order, with its warnings when
 * worked out already. `trouble` hears of a failure once each time it happens, never every frame.
 */
export function simThread(
  start: Station,
  ran: (r: Ran, failure?: FailureReport) => void,
  trouble: (what: ClockTrouble, error: unknown) => void = () => {},
  makeWorker: () => WorkerLike | undefined = browserWorker,
): SimThread {
  let generation = 0;
  // The station the page shows and the speed it asked for: what the page's clock carries on from if the worker fails.
  let shown = start;
  let speed = 0;
  let skipping = false;
  let worker = makeWorker();
  let core: SimCore | null = worker ? null : simCore(start);
  /** A tick failed: nothing runs until the page sets the speed or hands over a station. */
  let stopped = false;
  const send = (m: ToSim) => worker?.postMessage(m);

  function toPage(error: unknown): void {
    if (!worker) return;
    worker.terminate();
    worker = undefined;
    core = simCore(shown);
    core.adopt(shown, generation);
    core.setSpeed(speed, skipping);
    trouble("worker", error);
  }

  if (worker) {
    worker.onmessage = (e: MessageEvent<FromSim>) => {
      if (e.data.generation !== generation) return;
      shown = e.data.station;
      ran(e.data, e.data.failure);
    };
    worker.onerror = (e) => {
      // Handled here: it isn't an error of the page's as well.
      e.preventDefault();
      toPage(e.error ?? e.message ?? "The simulation's thread didn't load.");
    };
    worker.onmessageerror = (e) => toPage(e);
    send({ type: "adopt", station: start, generation });
  }

  return {
    get where() {
      return worker ? "worker" : "page";
    },
    adopt(station) {
      shown = station;
      generation += 1;
      stopped = false;
      core?.adopt(station, generation);
      send({ type: "adopt", station, generation });
    },
    setSpeed(next, skip) {
      speed = next;
      skipping = skip;
      stopped = false;
      core?.setSpeed(next, skip);
      send({ type: "speed", speed: next, skipping: skip });
    },
    frame(elapsedMs) {
      if (!core || stopped) return;
      let r: Ran | null;
      try {
        r = core.run(elapsedMs, FRAME_BUDGET_MS);
      } catch (error) {
        stopped = true;
        trouble("clock", error);
        return;
      }
      if (!r) return;
      shown = r.station;
      ran(r);
    },
  };
}
