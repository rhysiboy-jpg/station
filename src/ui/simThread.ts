// The page's side of the simulation's thread (#263). The clock runs on a Web
// Worker (sim.worker.ts) when the browser has one, and on the page, within
// each frame's time budget (#188), when it doesn't or when the worker fails
// (#316). Either way the page sees
// the same thing: stations handed back as ticks run.
import { knowReadings, type KnownReadings, type Station } from "../sim";
import { FRAME_BUDGET_MS } from "./frameBudget";
import { simCore, type Ran, type SimCore } from "./simCore";

export type ToSim = { type: "adopt"; station: Station; generation: number; unplayed: boolean } | { type: "speed"; speed: number; skipping: boolean };
/**
 * A run of ticks, with the station's warnings and its power as the worker works
 * them out, so the page doesn't have to for every station it draws. Sending the
 * power costs about a third of working it out again (#318, bench/baseline.md).
 */
export type FromSim = { type: "ran" } & Ran & KnownReadings;

export interface SimThread {
  /** Where the clock runs now: it moves to the page if its worker fails. */
  readonly where: "worker" | "page";
  /** Carry on from this station: a command was applied to it, or it was loaded. Stations from before it are ignored. `unplayed`: it's only being measured (simCore.ts). */
  adopt(station: Station, unplayed?: boolean): void;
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
 * `ran` gets every run of ticks that follows on from the station last adopted, in order. `trouble` hears of a failure once each time it happens, never every frame.
 */
export function simThread(
  start: Station,
  ran: (r: Ran) => void,
  trouble: (what: ClockTrouble, error: unknown) => void = () => {},
  makeWorker: () => WorkerLike | undefined = browserWorker,
): SimThread {
  let generation = 0;
  // The station the page shows and the speed it asked for: what the page's clock carries on from if the worker fails.
  let shown = start;
  let measured = false;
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
    core.adopt(shown, generation, measured);
    core.setSpeed(speed, skipping);
    trouble("worker", error);
  }

  if (worker) {
    worker.onmessage = (e: MessageEvent<FromSim>) => {
      if (e.data.generation !== generation) return;
      shown = e.data.station;
      knowReadings(shown, e.data);
      ran(e.data);
    };
    worker.onerror = (e) => {
      // Handled here: it isn't an error of the page's as well.
      e.preventDefault();
      toPage(e.error ?? e.message ?? "The simulation's thread didn't load.");
    };
    worker.onmessageerror = (e) => toPage(e);
    send({ type: "adopt", station: start, generation, unplayed: false });
  }

  return {
    get where() {
      return worker ? "worker" : "page";
    },
    adopt(station, unplayed = false) {
      shown = station;
      measured = unplayed;
      generation += 1;
      stopped = false;
      core?.adopt(station, generation, unplayed);
      send({ type: "adopt", station, generation, unplayed });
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
