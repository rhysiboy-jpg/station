// The browser benchmark: `npm run bench:fps`. Builds the game, serves the
// build, imports each bench station and measures frames per second paused
// and at 10× over a few seconds each, and how fast Skip to next runs, in
// headless Chromium. Then the 100-module station in each look at each level of
// detail (#273); `npm run bench:fps -- looks` for just those. `npm run bench:fps -- near` draws the
// zoomed-in view without one of its parts at a time (#307), to find what costs the time,
// or without just the ones named: `npm run bench:fps -- near "room light" crew`. And Skip to next five times
// over on the big sandbox stations (#262); `npm run bench:fps -- skip`.
// Camera mode on the 100-module station while the camera and what's round it move (#349); `npm run bench:fps -- camera`.
// The Title screen, how soon it can be used and how it runs (#363); `npm run bench:fps -- title`.
// Sound, part by part on the 100-module station (#378); `npm run bench:fps -- sound`.
// Crew moving about (#384) on a quiet station, where nothing else moves, and on the 100-module one, and a spacewalk (#387); `npm run bench:fps -- crew`.
// Without a window Chromium draws in software: add `--window` to open one and measure
// the computer's graphics card. Leave the window in front while it runs.
import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { chromium, type Browser, type Page } from "@playwright/test";
import { newGame } from "../e2e/screens";
import { applyCommand, createCampaign, readyMadeStation, saveStation, type Station } from "../src/sim";
import { PARTS } from "../src/view/leaveOut";
import { BENCH_STATIONS, fixturePath, loadFixture } from "./stations";

const WINDOWS = process.platform === "win32";
const PORT = 4199;
const URL = `http://localhost:${PORT}/`;
const SECONDS = 4;

async function waitForServer(): Promise<void> {
  for (let i = 0; i < 100; i++) {
    if (serverExited) throw new Error(`the preview server stopped: is port ${PORT} in use?`);
    try {
      if ((await fetch(URL)).ok) return;
    } catch {
      // Not up yet.
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error("the preview server didn't start");
}

/** Clicks through whatever opening pop-ups show. */
async function dismiss(page: Page): Promise<void> {
  for (let i = 0; i < 4; i++) {
    const b = page.getByRole("dialog").getByRole("button", { name: /^(Begin|Close|Got it|Start|Continue|OK|Assign)/ });
    if (await b.count()) await b.first().click().catch(() => undefined);
  }
}

/** Frame times over `SECONDS`, in milliseconds. */
const frames = (page: Page): Promise<number[]> =>
  page.evaluate(
    (seconds) =>
      new Promise<number[]>((done) => {
        const times: number[] = [];
        let last = performance.now();
        const end = last + seconds * 1000;
        const frame = (t: number) => {
          times.push(t - last);
          last = t;
          if (t < end) requestAnimationFrame(frame);
          else done(times);
        };
        requestAnimationFrame(frame);
      }),
    SECONDS,
  );

/** Frame times over `SECONDS`, shortest first, and the page's own work meanwhile (#263): what its main thread spends running script and tasks, in milliseconds a second. */
async function watched(page: Page): Promise<{ times: number[]; script: number; busy: number }> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const spent = async () => {
    const { metrics } = await cdp.send("Performance.getMetrics");
    return ["ScriptDuration", "TaskDuration"].map((name) => (metrics.find((m) => m.name === name)?.value ?? 0) * 1000) as [number, number];
  };
  const before = await spent();
  const times = (await frames(page)).sort((a, z) => a - z);
  const after = await spent();
  await cdp.detach();
  return { times, script: (after[0] - before[0]) / SECONDS, busy: (after[1] - before[1]) / SECONDS };
}

/** Runs at this speed for a few seconds and prints how it went. */
async function measure(page: Page, name: string, speed: number): Promise<void> {
  await page.locator(`[data-speed="${speed}"]`).click();
  await page.waitForTimeout(500);
  const draws = async () => Number((await page.locator("#view").getAttribute("data-draws")) ?? 0);
  const drawnBefore = await draws();
  const tick = async () => Number((await page.locator("#view").getAttribute("data-tick")) ?? 0);
  const tickBefore = await tick();
  const { times, script, busy } = await watched(page);
  // Ticks run a second (#263): at 10× the game wants 100.
  const tps = ((await tick()) - tickBefore) / SECONDS;
  // Station drawings made from scratch a second (#228): it should be near 0 unless the layout or what it shows changes.
  const redraws = ((await draws()) - drawnBefore) / SECONDS;
  const mean = times.reduce((a, t) => a + t, 0) / times.length;
  const at = (q: number) => (times[Math.floor(times.length * q)] as number).toFixed(1);
  console.log(`${name.padEnd(12)} ${speed === 0 ? "paused" : `${speed}×`.padEnd(6)}  ${(1000 / mean).toFixed(0).padStart(3)} fps  median ${at(0.5)} ms  p95 ${at(0.95)} ms  redraws ${redraws.toFixed(1)}/s  ${tps.toFixed(0)} ticks/s  page script ${script.toFixed(0)} ms/s, busy ${busy.toFixed(0)} ms/s`);
}

/**
 * The Illustrated look on the 100-module station at each level of detail
 * (#273): zoomed out, in the middle and zoomed in. The schematic at the same
 * zoom, with no Earth behind it, and Earth with one module in front of it,
 * are what to compare it with.
 */
const ZOOMS = [
  { level: "far", zoom: 0.35 },
  { level: "middle", zoom: 0.75 },
  { level: "near", zoom: 1.5 },
] as const;

async function measureLooks(browser: Browser): Promise<void> {
  const b = BENCH_STATIONS.find((s) => s.name === "sandbox 100")!;
  for (const look of ["schematic", "Earth alone", "illustrated"]) {
    for (const { level, zoom } of look === "Earth alone" ? ZOOMS.slice(0, 1) : ZOOMS) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.addInitScript(({ look, zoom }) => {
        localStorage.setItem("orbitwright.look", look);
        localStorage.setItem("orbitwright.zoom", String(zoom));
      }, { look: look === "schematic" ? look : "illustrated", zoom });
      await page.goto(URL);
      await newGame(page, b.mode);
      await dismiss(page);
      await page.locator('[data-speed="0"]').click();
      // Earth alone: a new sandbox, one module.
      if (look !== "Earth alone") await page.locator("#import-file").setInputFiles({ name: b.file, mimeType: "application/json", buffer: readFileSync(fixturePath(b.file)) });
      await dismiss(page);
      await page.waitForTimeout(1500);
      const objects = await page.locator("#view").getAttribute("data-objects");
      console.log(`${look}, ${level} (zoom ${zoom}): ${objects} display objects`);
      for (const speed of [0, 10]) await measure(page, `  ${level}`, speed);
      await page.close();
    }
  }
}

/**
 * Counts what each frame asks of the graphics card, and times the card itself
 * where the browser allows it, by standing in for the canvas's drawing calls.
 * Set up before the game starts.
 */
function watchCard(): void {
  type Seen = { frames: number; calls: number; corners: number; gpu: number[]; timed: boolean };
  const seen: Seen = { frames: 0, calls: 0, corners: 0, gpu: [], timed: false };
  (window as unknown as { card: Seen }).card = seen;
  let gl: WebGL2RenderingContext | undefined;
  let timer: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null;
  const proto = WebGL2RenderingContext.prototype;
  const { drawElements, drawArrays } = proto;
  const count = (context: WebGL2RenderingContext, corners: number): void => {
    if (gl !== context) {
      gl = context;
      timer = context.getExtension("EXT_disjoint_timer_query_webgl2") as typeof timer;
      seen.timed = timer !== null;
    }
    seen.calls++;
    seen.corners += corners;
  };
  proto.drawElements = function (mode, n, type, offset) {
    count(this, n);
    drawElements.call(this, mode, n, type, offset);
  };
  proto.drawArrays = function (mode, first, n) {
    count(this, n);
    drawArrays.call(this, mode, first, n);
  };
  // Each frame timed whole. The card answers a few frames later.
  const waiting: WebGLQuery[] = [];
  const request = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (frame) =>
    request((t) => {
      if (!gl || !timer) {
        const calls = seen.calls;
        frame(t);
        if (seen.calls > calls) seen.frames++;
        return;
      }
      if (gl.getParameter(timer.GPU_DISJOINT_EXT)) waiting.splice(0).forEach((q) => gl!.deleteQuery(q));
      while (waiting[0] && gl.getQueryParameter(waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
        const done = waiting.shift()!;
        seen.gpu.push(Number(gl.getQueryParameter(done, gl.QUERY_RESULT)) / 1e6);
        gl.deleteQuery(done);
      }
      const before = seen.calls;
      const query = gl.createQuery()!;
      gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      frame(t);
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      // The benchmark's own callback draws nothing: not a frame.
      if (seen.calls > before) {
        seen.frames++;
        waiting.push(query);
      } else gl.deleteQuery(query);
    });
}

/**
 * The 100-module station zoomed in at 10×, drawn without one part at a time
 * (#307), or only without those named. The middle zoom and the schematic,
 * which hold their frame rate, are what to compare it with.
 */
async function measureNear(browser: Browser, named: string[]): Promise<void> {
  const b = BENCH_STATIONS.find((s) => s.name === "sandbox 100")!;
  type Run = { name: string; without?: string; look?: string; zoom?: number };
  const whole: Run = { name: "whole" };
  const parts = Object.keys(PARTS).filter((part) => named.length === 0 || named.includes(part));
  // Whole again after every few, and everything a second time in reverse: a laptop slows as it warms up.
  const pass: Run[] = [
    { name: "schematic", look: "schematic" },
    { name: "middle zoom", zoom: 0.75 },
    ...parts.flatMap((part, i) => [...(i % 4 === 0 ? [whole] : []), { name: `without ${part}`, without: part }]),
  ];
  const results = new Map<string, string[]>();
  for (const { name, without = "", look = "illustrated", zoom = 1.5 } of [...pass, ...[...pass].reverse()]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    // vite-node's compiler names functions with a helper the page doesn't have.
    await page.addInitScript("globalThis.__name ??= (f) => f");
    await page.addInitScript(watchCard);
    await page.addInitScript(({ look, zoom }) => {
      localStorage.setItem("orbitwright.look", look);
      localStorage.setItem("orbitwright.zoom", String(zoom));
    }, { look, zoom });
    await page.goto(`${URL}?without=${encodeURIComponent(without)}`);
    await newGame(page, b.mode);
    await dismiss(page);
    await page.locator('[data-speed="0"]').click();
    await page.locator("#import-file").setInputFiles({ name: b.file, mimeType: "application/json", buffer: readFileSync(fixturePath(b.file)) });
    await dismiss(page);
    await page.locator('[data-speed="10"]').click();
    await page.waitForTimeout(1500);
    const card = () => page.evaluate(() => {
      const c = (window as unknown as { card: { calls: number; corners: number; gpu: number[]; timed: boolean } }).card;
      return { calls: c.calls, corners: c.corners, gpu: c.gpu.splice(0), timed: c.timed };
    });
    const before = await card();
    const times = (await frames(page)).sort((a, z) => a - z);
    const after = await card();
    await page.close();
    const gpu = after.gpu.sort((a, z) => a - z);
    const of = (list: number[], q: number) => list[Math.floor(list.length * q)]?.toFixed(1) ?? "-";
    const each = (n: number) => (n / times.length).toFixed(0);
    const line = `${((times.length * 1000) / times.reduce((a, t) => a + t, 0)).toFixed(0).padStart(3)} fps  p95 ${of(times, 0.95).padStart(5)} ms  card ${after.timed ? `${of(gpu, 0.5)} ms (p95 ${of(gpu, 0.95)})` : "not timed"}  ${each(after.calls - before.calls)} draw calls  ${each((after.corners - before.corners) / 3)} triangles a frame`;
    console.log(`  ${name.padEnd(22)} ${line}`);
    results.set(name, [...(results.get(name) ?? []), line]);
  }
  console.log("\nTogether:");
  for (const [name, lines] of results) for (const line of lines) console.log(`  ${name.padEnd(22)} ${line}`);
}

/** A new campaign with a pair out fitting an antenna, a second from done. */
function spacewalkEnding(): Station {
  const start = createCampaign(1);
  const c = start.campaign!;
  const stocked = { ...start, campaign: { ...c, cargo: { ...c.cargo, equipment: { ...c.cargo.equipment, antenna: 1 } } } };
  const habitat = start.modules.find((m) => m.type === "habitat")!.id;
  const queued = applyCommand(stocked, { type: "queue-install", moduleId: habitat, mount: { kind: "hardpoint", index: 1 }, equipment: "antenna" });
  if (!queued.ok) throw new Error(queued.message);
  const after = queued.station.campaign!;
  return { ...queued.station, campaign: { ...after, jobs: after.jobs.map((j) => ({ ...j, progress: j.duration - 10 })) } };
}

/**
 * What the crew moving about costs (#384): the ready-made station, where all four are on the screen and nothing else
 * moves, and the 100-module one. Each twice, the second time in reverse, as a laptop slows as it warms up. To compare
 * with before, run this file on a checkout from before them. The spacewalk (#387) is a pair on their way back in along
 * the hull; `-- crew spacewalk` runs just that.
 */
async function measureCrew(browser: Browser, named: string[]): Promise<void> {
  const big = readFileSync(fixturePath(BENCH_STATIONS.find((s) => s.name === "sandbox 100")!.file));
  const quiet = Buffer.from(saveStation(readyMadeStation()));
  const pass = [
    { name: "ready-made, 1x", buffer: quiet, zoom: 1, speed: 1 },
    { name: "ready-made, 10x", buffer: quiet, zoom: 1, speed: 10 },
    { name: "100 modules, 1x", buffer: big, zoom: 1.5, speed: 1 },
    { name: "100 modules, 10x", buffer: big, zoom: 1.5, speed: 10 },
    { name: "spacewalk, 1x", buffer: Buffer.from(saveStation(spacewalkEnding())), zoom: 1, speed: 1 },
  ].filter(({ name }) => named.length === 0 || named.some((n) => name.includes(n)));
  for (const { name, buffer, zoom, speed } of [...pass, ...[...pass].reverse()]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    // vite-node's compiler names functions with a helper the page doesn't have.
    await page.addInitScript("globalThis.__name ??= (f) => f");
    await page.addInitScript(watchCard);
    await page.addInitScript((zoom) => {
      localStorage.setItem("orbitwright.look", "illustrated");
      localStorage.setItem("orbitwright.zoom", String(zoom));
    }, zoom);
    await page.goto(URL);
    await newGame(page, "Sandbox");
    await dismiss(page);
    await page.locator('[data-speed="0"]').click();
    await page.locator("#import-file").setInputFiles({ name: "station.json", mimeType: "application/json", buffer });
    await dismiss(page);
    await page.locator(`[data-speed="${speed}"]`).click();
    await page.waitForTimeout(1500);
    const card = () => page.evaluate(() => {
      const c = (window as unknown as { card: { frames: number; gpu: number[]; timed: boolean } }).card;
      return { frames: c.frames, gpu: c.gpu.splice(0), timed: c.timed };
    });
    const before = await card();
    const { times, script } = await watched(page);
    const after = await card();
    await page.close();
    const gpu = after.gpu.sort((a, z) => a - z);
    const of = (list: number[], q: number) => list[Math.floor(list.length * q)]?.toFixed(1) ?? "-";
    const all = gpu.reduce((a, t) => a + t, 0) / SECONDS;
    console.log(
      `  ${name.padEnd(17)} ${((times.length * 1000) / times.reduce((a, t) => a + t, 0)).toFixed(0).padStart(3)} fps  p95 ${of(times, 0.95).padStart(5)} ms  drawn ${((after.frames - before.frames) / SECONDS).toFixed(0).padStart(2)}/s  page script ${script.toFixed(0).padStart(3)} ms/s  card ${after.timed ? `${of(gpu, 0.5)} ms a drawing, ${all.toFixed(0)} ms/s` : "not timed"}`,
    );
  }
}

/** Runs Skip to next once on the station loaded, whose clock is at `start`, and prints its rate. */
async function measureSkip(page: Page, name: string, start: number): Promise<void> {
  // Skip to next first (#265), on the station as loaded: it runs the clock at 100× (1,000 ticks a second)
  // until something needs the player, and won't start once a warning is up.
  // Campaign stations skip quiet stretches in one jump, so their figure is how long the skip took.
  // Watched from the page, so a skip that stops is seen within a few milliseconds.
  const watch = page.evaluate(({ seconds, start }) => new Promise<{ ticks: number[]; times: number[]; ended: boolean }>((done) => {
    const view = document.getElementById("view") as HTMLElement;
    const button = document.getElementById("skip-next") as HTMLElement;
    // Written only as ticks run, so a station just loaded still shows the last one's.
    delete view.dataset.tick;
    const tick = () => Number(view.dataset.tick ?? start);
    const ticks = [tick()];
    const times = [performance.now()];
    // From the click itself: what drives the page takes a moment to get to it.
    button.addEventListener("click", () => (times[0] = performance.now()), { capture: true, once: true });
    const end = performance.now() + seconds * 1000;
    let started = false;
    const look = () => {
      const pressed = button.getAttribute("aria-pressed") === "true";
      started ||= pressed;
      if (tick() !== ticks[ticks.length - 1]) { ticks.push(tick()); times.push(performance.now()); }
      const ended = started && !pressed;
      if (ended || performance.now() > end) done({ ticks, times, ended });
      else setTimeout(look, 5);
    };
    look();
  }), { seconds: SECONDS, start });
  await page.locator("#skip-next").click();
  const { ticks, times, ended } = await watch;
  const at = (list: number[], i: number) => list[i < 0 ? list.length + i : i] as number;
  const skipped = at(ticks, -1) - at(ticks, 0);
  const seconds = (at(times, -1) - at(times, 0)) / 1000;
  // Steady: from the first tick seen to the last, leaving out how long the skip took to start.
  const steady = ticks.length > 2 ? (at(ticks, -1) - at(ticks, 1)) / ((at(times, -1) - at(times, 1)) / 1000) : NaN;
  console.log(
    `${name.padEnd(12)} skip    ${(skipped / Math.max(seconds, 1e-3)).toFixed(0).padStart(6)} ticks/s  steady ${Number.isFinite(steady) ? steady.toFixed(0) : "-"} ticks/s  (${skipped} ticks in ${seconds.toFixed(1)} s, ${ended ? "stopped" : "still skipping"})`,
  );
}

/**
 * Skip to next on the big sandbox stations, five times over (#262): a skip there ends within 500 ticks, before
 * the browser has finished compiling the simulation, so the later ones show the rate a long skip settles at.
 */
async function measureSkips(browser: Browser): Promise<void> {
  for (const b of BENCH_STATIONS.filter((s) => s.name === "sandbox 50" || s.name === "sandbox 100")) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(URL);
    await newGame(page, b.mode);
    await dismiss(page);
    for (let i = 0; i < 5; i++) {
      await page.locator('[data-speed="0"]').click();
      await page.locator("#import-file").setInputFiles({ name: b.file, mimeType: "application/json", buffer: readFileSync(fixturePath(b.file)) });
      await dismiss(page);
      await page.waitForTimeout(500);
      await measureSkip(page, b.name, loadFixture(b.file).tick);
    }
    await page.close();
  }
}

/** What's heard in each part of the sound run: the volumes it's not at their usual, and how far ahead sound is worked out, in seconds, when it's not the game's own choice. */
const HEARD: Record<string, { muted?: boolean; music?: boolean; hum?: boolean; ahead?: number }> = {
  silent: { muted: true },
  // The browser's sound runs, with nothing in it.
  "sound, but empty": {},
  "hum alone": { hum: true },
  "music alone": { music: true },
  both: { music: true, hum: true },
  "both, 0.01 s ahead": { music: true, hum: true, ahead: 0.01 },
  "both, 0.15 s ahead": { music: true, hum: true, ahead: 0.15 },
};

/**
 * What sound costs (#378): the 100-module station zoomed in at 10×, with each part of the sound alone and together, and
 * with sound worked out less and further ahead than the game does. Each starts from the same moment, and all are measured
 * again in reverse, as a laptop slows down when it warms up. Sound is mostly worked out outside the page, so this adds
 * up every process the browser runs too.
 */
async function measureSound(browser: Browser): Promise<void> {
  const b = BENCH_STATIONS.find((s) => s.name === "sandbox 100")!;
  const cdp = await browser.newBrowserCDPSession();
  const processes = async () => new Map((await cdp.send("SystemInfo.getProcessInfo")).processInfo.map((p) => [p.id, p.cpuTime]));
  for (const name of [...Object.keys(HEARD), ...Object.keys(HEARD).reverse()]) {
    const { muted = false, music = false, hum = false, ahead } = HEARD[name]!;
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.addInitScript(({ kept, ahead }) => {
      for (const [key, value] of Object.entries(kept)) localStorage.setItem(`orbitwright.${key}`, value);
      // A refresh part way through would spoil the run.
      window.addEventListener("keydown", (e) => (e.key === "F5" || (e.ctrlKey && e.key.toLowerCase() === "r")) && e.preventDefault(), { capture: true });
      const Usual = window.AudioContext;
      window.AudioContext = class extends Usual {
        constructor(options?: AudioContextOptions) {
          super(ahead === undefined ? options : { ...options, latencyHint: ahead });
          (window as unknown as { heardBy: AudioContext }).heardBy = this;
        }
      };
    }, { ahead, kept: { look: "illustrated", zoom: "1.5", pauseDecisions: "off", mute: muted ? "on" : "off", volumeMusic: music ? "60" : "0", volumeStation: hum ? "60" : "0" } });
    await page.goto(URL);
    await newGame(page, b.mode);
    await dismiss(page);
    await page.locator('[data-speed="0"]').click();
    await page.locator("#import-file").setInputFiles({ name: b.file, mimeType: "application/json", buffer: readFileSync(fixturePath(b.file)) });
    await dismiss(page);
    // The game's first piece waits for the station to be heard, and the alarms are made ready one at a time meanwhile.
    await page.waitForTimeout(16_000);
    if (music) await page.waitForSelector("body[data-music]", { state: "attached", timeout: 60_000 }).catch(() => console.log("  no music started: is the window in front, and has the computer a way to play sound?"));
    // The station overheats a few seconds in, which changes the music: that's over before measuring starts.
    await page.locator('[data-speed="10"]').click();
    await page.waitForTimeout(10_000);
    for (let i = 0; i < 2; i++) {
      const before = await processes();
      const from = performance.now();
      const { times, script } = await watched(page);
      const seconds = (performance.now() - from) / 1000;
      const all = [...(await processes())].reduce((sum, [id, time]) => sum + time - (before.get(id) ?? time), 0);
      const sound = await page.evaluate(() => {
        const by = (window as unknown as { heardBy?: AudioContext }).heardBy;
        return by ? `${by.state}, ${(by.baseLatency * 1000).toFixed(0)} ms at a time` : "none";
      });
      console.log(`  ${name.padEnd(19)} ${((times.length * 1000) / times.reduce((a, t) => a + t, 0)).toFixed(0).padStart(3)} fps  p95 ${(times[Math.floor(times.length * 0.95)] as number).toFixed(1)} ms  page script ${script.toFixed(0)} ms/s  whole browser ${((all * 1000) / seconds).toFixed(0)} ms/s  (${sound}${music ? `, ${(await page.locator("body").getAttribute("data-music")) ?? "no music"}` : ""})`);
    }
    await page.close();
  }
  await cdp.detach();
}

/** Notes when the title can first be used, when its station shows and when Earth is behind it, from when the page was asked for. */
function watchOpening(): void {
  const seen = { press: 0, station: 0, earth: 0 };
  (window as unknown as { opening: typeof seen }).opening = seen;
  const look = (): void => {
    const view = document.getElementById("view");
    if (!seen.press && document.querySelector('[data-screen="title"]:not([hidden]) .chosen')) seen.press = performance.now();
    if (!seen.station && view?.dataset.portrait) seen.station = performance.now();
    if (!seen.earth && view?.dataset.portraitEarth) seen.earth = performance.now();
    if (!seen.earth) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

/**
 * The Title screen (#363): opened five times by a browser with nothing downloaded, and how it runs while Earth drifts.
 * On a first visit, with the ready-made station behind it, and with the 100-module station to carry on with.
 */
async function measureTitle(browser: Browser): Promise<void> {
  const b = BENCH_STATIONS.find((s) => s.name === "sandbox 100")!;
  const playing = await browser.newContext();
  const game = await playing.newPage();
  await game.goto(URL);
  await newGame(game, b.mode);
  await game.locator("#import-file").setInputFiles({ name: b.file, mimeType: "application/json", buffer: readFileSync(fixturePath(b.file)) });
  await game.reload();
  const kept = await playing.storageState();
  await playing.close();
  const middle = (list: number[]) => [...list].sort((a, z) => a - z)[Math.floor(list.length / 2)] as number;
  for (const [name, storageState] of [["first visit", undefined], ["100 modules", kept]] as const) {
    const opened: { press: number; station: number; earth: number }[] = [];
    for (let i = 0; i < 5; i++) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState });
      const page = await context.newPage();
      await page.addInitScript("globalThis.__name ??= (f) => f");
      await page.addInitScript(watchCard);
      await page.addInitScript(watchOpening);
      await page.goto(URL);
      type Opening = typeof opened[number];
      await page.waitForFunction(() => (window as unknown as { opening: Opening }).opening.earth > 0, undefined, { timeout: 60_000 });
      opened.push(await page.evaluate(() => (window as unknown as { opening: Opening }).opening));
      if (i === 4) {
        await page.waitForTimeout(1500);
        const card = () => page.evaluate(() => {
          const c = (window as unknown as { card: { gpu: number[]; timed: boolean } }).card;
          return { gpu: c.gpu.splice(0), timed: c.timed };
        });
        await card();
        const { times, script, busy } = await watched(page);
        const { gpu, timed } = await card();
        const of = (list: number[], q: number) => list[Math.floor(list.length * q)]?.toFixed(1) ?? "-";
        gpu.sort((a, z) => a - z);
        for (const [what, when] of [["can be used", "press"], ["station shows", "station"], ["Earth behind it", "earth"]] as const) {
          const list = opened.map((o) => o[when]);
          console.log(`${name.padEnd(12)} ${what.padEnd(16)} ${middle(list).toFixed(0).padStart(5)} ms (${Math.min(...list).toFixed(0)} to ${Math.max(...list).toFixed(0)})`);
        }
        console.log(
          `${name.padEnd(12)} running          ${((times.length * 1000) / times.reduce((a, t) => a + t, 0)).toFixed(0).padStart(5)} fps  median ${of(times, 0.5)} ms  p95 ${of(times, 0.95)} ms  card ${timed ? `${of(gpu, 0.5)} ms (p95 ${of(gpu, 0.95)})` : "not timed"}  page script ${script.toFixed(0)} ms/s, busy ${busy.toFixed(0)} ms/s`,
        );
      }
      await context.close();
    }
  }
}

/**
 * Camera mode on the 100-module station (#349), changing something every frame, as nothing is drawn between changes:
 * the camera, Earth, or the sun, whose shadows are worked out again each time. Then with a nebula, with six astronauts,
 * and on a screen twice as sharp. All of it a second time in reverse, as a laptop slows as it warms up.
 */
async function measureCamera(browser: Browser): Promise<void> {
  const b = BENCH_STATIONS.find((s) => s.name === "sandbox 100")!;
  type Run = { name: string; key?: string; sun?: boolean; zoom?: number; nebula?: boolean; people?: number; sharp?: number };
  const pass: Run[] = [
    { name: "looking round" },
    { name: "looking round, close up", zoom: 8 },
    { name: "turning Earth", key: "l" },
    { name: "moving the sun", sun: true },
    { name: "with a nebula", nebula: true },
    { name: "with six astronauts", people: 6 },
    { name: "screen twice as sharp", sharp: 2 },
    { name: "all of it, twice as sharp", sharp: 2, nebula: true, people: 6 },
  ];
  const results = new Map<string, string[]>();
  for (const { name, key = "ArrowRight", sun = false, zoom = 0, nebula = false, people = 0, sharp = 1 } of [...pass, ...[...pass].reverse()]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: sharp });
    await page.addInitScript("globalThis.__name ??= (f) => f");
    await page.goto(URL);
    await newGame(page, b.mode);
    await dismiss(page);
    await page.locator('[data-speed="0"]').click();
    await page.locator("#import-file").setInputFiles({ name: b.file, mimeType: "application/json", buffer: readFileSync(fixturePath(b.file)) });
    await dismiss(page);
    await page.waitForTimeout(500);
    const opened = await page.evaluate(async () => {
      const from = performance.now();
      (document.getElementById("open-camera") as HTMLElement).click();
      const layer = document.getElementById("camera-mode") as HTMLElement;
      while (layer.dataset.earth !== "ready") {
        if (layer.hidden) throw new Error(`Camera mode closed: ${document.getElementById("message")?.textContent}`);
        await new Promise((done) => setTimeout(done, 20));
      }
      return performance.now() - from;
    });
    for (let i = 0; i < people; i++) await page.keyboard.press("n");
    for (let i = 0; i < zoom; i++) await page.keyboard.press("+");
    if (nebula) await page.locator("#camera-nebula").fill("100");
    await page.waitForTimeout(500);
    // Changes something each frame while the frames are timed.
    await page.evaluate(({ key, sun }) => {
      const slider = document.getElementById("camera-sun-round") as HTMLInputElement;
      const move = () => {
        if (sun) {
          slider.value = String((Number(slider.value) + 2) % 360);
          slider.dispatchEvent(new Event("input"));
        } else window.dispatchEvent(new KeyboardEvent("keydown", { key }));
        requestAnimationFrame(move);
      };
      requestAnimationFrame(move);
    }, { key, sun });
    await page.waitForTimeout(500);
    const times = (await frames(page)).sort((a, z) => a - z);
    await page.close();
    const at = (q: number) => (times[Math.floor(times.length * q)] as number).toFixed(1).padStart(5);
    const line = `${((times.length * 1000) / times.reduce((a, t) => a + t, 0)).toFixed(0).padStart(3)} fps  median ${at(0.5)} ms  p95 ${at(0.95)} ms  opened in ${(opened / 1000).toFixed(1)} s`;
    console.log(`  ${name.padEnd(26)} ${line}`);
    results.set(name, [...(results.get(name) ?? []), line]);
  }
  console.log("\nCamera mode, 100 modules:");
  for (const [name, lines] of results) for (const line of lines) console.log(`  ${name.padEnd(26)} ${line}`);
}

// Another server on the port would be measured in its place.
if (await fetch(URL).then(() => true, () => false)) throw new Error(`port ${PORT} is in use: stop the server on it first`);
// Its own process group, so stopping it stops vite too and not just npx: a server left
// running would answer the next run's requests from whatever it was serving.
const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], { stdio: "ignore", detached: !WINDOWS, shell: WINDOWS });
let serverExited = false;
server.on("exit", () => (serverExited = true));
try {
  await waitForServer();
  const args = process.argv.slice(2);
  const browser = await chromium.launch({ headless: !args.includes("--window") });
  // What draws: a graphics card's name, or SwiftShader, which is software.
  const probe = await browser.newPage();
  const renderer = await probe.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "unknown";
  });
  await probe.close();
  console.log(`Drawn by: ${renderer}`);
  // Names given on the command line pick stations: `npm run bench:fps -- "sandbox 100"`.
  const only = args.filter((a) => !a.startsWith("--"));
  for (const b of BENCH_STATIONS.filter((s) => only.length === 0 || only.includes(s.name))) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    // Decisions would pause the clock part way through a measurement.
    await page.addInitScript(() => localStorage.setItem("orbitwright.pauseDecisions", "off"));
    await page.goto(URL);
    await newGame(page, b.mode);
    await dismiss(page);
    await page.locator('[data-speed="0"]').click();
    await page.locator("#import-file").setInputFiles({ name: b.file, mimeType: "application/json", buffer: readFileSync(fixturePath(b.file)) });
    await dismiss(page);
    // Skip to next first (#265), on the station as loaded.
    await measureSkip(page, b.name, loadFixture(b.file).tick);
    // Back to the station as saved for the speeds.
    await page.locator('[data-speed="0"]').click();
    await page.locator("#import-file").setInputFiles({ name: b.file, mimeType: "application/json", buffer: readFileSync(fixturePath(b.file)) });
    await dismiss(page);
    for (const speed of [0, 10]) await measure(page, b.name, speed);
    await page.close();
  }
  if (only.length === 0 || only.includes("skip")) await measureSkips(browser);
  if (only.length === 0 || only.includes("looks")) await measureLooks(browser);
  if (only.length === 0 || only.includes("title")) await measureTitle(browser);
  if (only.includes("sound")) await measureSound(browser);
  if (only.includes("camera")) await measureCamera(browser);
  if (only[0] === "crew") await measureCrew(browser, only.slice(1));
  // Asked for by name only: it takes several minutes, and answers one question.
  if (only.includes("near")) await measureNear(browser, only.filter((a) => a !== "near"));
  await browser.close();
} finally {
  try {
    if (WINDOWS) spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"]);
    else process.kill(-(server.pid as number));
  } catch {
    // Already gone.
  }
}
