// The speed test (#417): plays two ready-made stations for about a minute, as the game itself draws them, and measures
// how smoothly they're drawn, so that anyone can say how the game runs on their computer. What it found is put in words by
// speedReport.ts. Every scene is measured twice, the second time in reverse, as a laptop slows down as it warms up.
import { loadStation, readyMadeStation, type Station } from "../sim";
import { desktop } from "./desktop";
import { createMeter } from "./frameMeter";
import { esc } from "./html";
import { DOTS, headline, linesOf, notesOf, reportOf, SCENES, type Findings, type Measurement, type Scene } from "./speedReport";
import { download } from "./saves";
import { note } from "./trouble";

/** What the test needs of the game. */
export interface SpeedTestHost {
  /** Leaves the title, and draws by the usual settings whatever the player's are. */
  begin(): void;
  /** Plays this station from its start, with this many dots drawn. */
  show(station: Station, scene: { zoom: number; speed: number; dots: number }): void;
  /** Stops the clock, so that nothing else is being worked out. */
  rest(): void;
  tick(): number;
  reducedMotion(): boolean;
  /** Puts everything back, at the title. */
  end(): void;
  /** Shows the Speed test screen again. */
  reopen(): void;
}

export interface SpeedTest {
  running(): boolean;
  /** Stops a test that's running: the graphics have stopped, or something else has gone wrong. */
  stop(): void;
  /** Fills the screen before it shows. */
  fill(cameBack: boolean): void;
  /** Draws a frame, timing it while a scene is measured. */
  timed(gl: WebGL2RenderingContext | undefined, frame: () => void): void;
}

const SETTLE_MS = 2000;
/** The first scene has Earth to load and the graphics to get ready, which isn't what's being measured. */
const FIRST_SETTLE_MS = 6000;
const MEASURE_MS = 5000;
/** For the browser tests, which can't wait a minute, and draw without a graphics card: a share of the usual times, and of the usual dots. */
const HURRY = Number(new URLSearchParams(location.search).get("speed-test")) || 1;

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
class Stopped extends Error {}

/** How long a fixed piece of work takes, at its best of a few tries: how fast the processor runs now. */
function processorTime(): number {
  const once = (): number => {
    const from = performance.now();
    let n = 1;
    for (let i = 0; i < 4_000_000; i++) n = (Math.imul(n, 1103515245) + 12345) | 0;
    // Never true, but it stops the work being left out as unused.
    if (n === 0.5) throw new Error();
    return performance.now() - from;
  };
  return Math.min(...Array.from({ length: 6 }, once));
}

const inFront = (): boolean => document.visibilityState === "visible" && document.hasFocus();
/** Whether it runs on battery. Not every browser says. */
async function onBattery(): Promise<boolean | null> {
  const battery = await (navigator as { getBattery?: () => Promise<{ charging: boolean }> }).getBattery?.().catch(() => undefined);
  return battery ? !battery.charging : null;
}

function drawnBy(gl: WebGL2RenderingContext | null): string {
  const named = gl?.getExtension("WEBGL_debug_renderer_info");
  return gl ? String(gl.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "not WebGL";
}

/** What it runs on: the desktop version knows, and a browser says only a little. */
const computer = (): string[] => [
  ...(desktop()?.computer() ?? [`Runs in: ${navigator.userAgent}`, `Processor threads: ${navigator.hardwareConcurrency}`]),
  `Window: ${innerWidth}x${innerHeight}, ${devicePixelRatio} dots a pixel`,
];

export function bindSpeedTest(host: SpeedTestHost): SpeedTest {
  const strip = el<HTMLDialogElement>("speed-run");
  const meter = createMeter();
  let running = false;
  let stopped = false;
  let gl: WebGL2RenderingContext | null = null;
  let report = "";

  const check = (): void => {
    if (stopped) throw new Stopped();
  };
  const say = (text: string): void => {
    if (el("speed-run-text").textContent !== text) el("speed-run-text").textContent = text;
  };

  /** Runs for this long, unless the window is left or changes size: then false. `frame` has each frame's time. */
  const undisturbed = (ms: number, frame: (took: number) => void = () => undefined): Promise<boolean> =>
    new Promise((done) => {
      let last = 0;
      let over = false;
      const finish = (fine: boolean): void => {
        if (over) return;
        over = true;
        for (const event of ["blur", "resize"]) window.removeEventListener(event, disturbed);
        document.removeEventListener("visibilitychange", disturbed);
        done(fine);
      };
      const disturbed = (): void => finish(false);
      for (const event of ["blur", "resize"]) window.addEventListener(event, disturbed);
      document.addEventListener("visibilitychange", disturbed);
      const from = performance.now();
      const next = (now: number): void => {
        if (over) return;
        if (last) frame(now - last);
        last = now;
        if (stopped || performance.now() - from >= ms) finish(true);
        else requestAnimationFrame(next);
      };
      requestAnimationFrame(next);
    });

  async function measure(scene: Scene, station: Station, settle: number): Promise<Measurement | null> {
    host.rest();
    await wait(200 * HURRY);
    const processor = processorTime();
    // The same part of the station, whatever size the window is.
    const size = Math.min(innerWidth / 1440, innerHeight / 900);
    host.show(station, { zoom: scene.zoom * size, speed: scene.speed, dots: DOTS[scene.sharpness] * HURRY });
    if (!(await undisturbed(settle * HURRY))) return null;
    check();
    const frames: number[] = [];
    const [from, tick] = [performance.now(), host.tick()];
    meter.start();
    const fine = await undisturbed(MEASURE_MS * HURRY, (took) => frames.push(took));
    const ms = performance.now() - from;
    const spent = meter.over(ms);
    meter.stop();
    check();
    return fine ? { frames, ...spent, ticks: ((host.tick() - tick) * 1000) / ms, processor } : null;
  }

  async function run(): Promise<Findings> {
    const read = loadStation((await import("../../bench/fixtures/sandbox100.json?raw")).default);
    if (!read.ok) throw new Error(read.message);
    const stations = { small: readyMadeStation(), large: read.station };
    const results = SCENES.map((scene) => ({ scene, runs: [] as Measurement[] }));
    const round = [...results, ...[...results].reverse()];
    const bar = el<HTMLProgressElement>("speed-run-bar");
    bar.max = round.length;
    let interrupted = 0;
    let battery = await onBattery();
    for (const [i, { scene, runs }] of round.entries()) {
      bar.value = i;
      for (;;) {
        check();
        if (!inFront()) {
          say("Waiting: click here to carry on. This window has to stay in front.");
          await wait(250);
          continue;
        }
        say(`${i + 1} of ${round.length}: ${scene.name}`);
        const measured = await measure(scene, stations[scene.station], i === 0 ? FIRST_SETTLE_MS : SETTLE_MS);
        if (measured) {
          runs.push(measured);
          break;
        }
        interrupted++;
      }
    }
    // Unplugged part way counts too.
    battery = (await onBattery()) || battery;
    return { results, computer: computer(), drawnBy: drawnBy(gl), onBattery: battery, interrupted, reducedMotion: host.reducedMotion() };
  }

  function showFindings(found: Findings): void {
    report = reportOf(found, new Date());
    el("speed-headline").textContent = headline(found);
    el("speed-lines").innerHTML = linesOf(found).map(({ name, fps, verdict }) => `<tr><th scope="row">${esc(name)}</th><td>${fps} frames a second</td><td>${verdict}</td></tr>`).join("");
    el("speed-notes").innerHTML = notesOf(found).map((text) => `<li>${esc(text)}</li>`).join("");
    el<HTMLTextAreaElement>("speed-report").value = report;
  }

  async function start(): Promise<void> {
    if (running) return;
    running = true;
    stopped = false;
    report = "";
    let trouble = "";
    say("Getting ready");
    try {
      host.begin();
      strip.showModal();
      showFindings(await run());
    } catch (error) {
      if (!(error instanceof Stopped)) {
        note("The speed test", error);
        trouble = "The test couldn't finish. Start the game again, then try once more.";
      }
    } finally {
      meter.stop();
      running = false;
      strip.close();
      host.end();
      el("speed-trouble").textContent = trouble;
      host.reopen();
    }
  }

  const stop = (): void => void (stopped = true);
  // Esc stops it too.
  strip.addEventListener("cancel", (e) => {
    e.preventDefault();
    stop();
  });
  el("speed-stop").addEventListener("click", stop);
  el("speed-start").addEventListener("click", () => void start());
  el("speed-copy").addEventListener("click", () => {
    const text = el<HTMLTextAreaElement>("speed-report");
    text.select();
    // The newer way needs a permission that the desktop version gives to nothing.
    const copied = document.execCommand("copy");
    el("speed-told").textContent = copied ? "Copied." : "Couldn't copy it. Save it as a file instead.";
  });
  el("speed-save").addEventListener("click", () => download(new Blob([report.replaceAll("\n", "\r\n")], { type: "text/plain" }), "earthstar-speed-test.txt"));

  return {
    running: () => running,
    stop,
    fill: () => {
      const found = report !== "";
      el("speed-before").hidden = found;
      el("speed-found").hidden = !found;
      for (const id of ["speed-copy", "speed-save"]) el(id).hidden = !found;
      el("speed-start").textContent = found ? "Run again" : "Start";
      el("speed-told").textContent = "";
    },
    timed: (context, frame) => {
      gl = context ?? gl;
      meter.timed(context, frame);
    },
  };
}
