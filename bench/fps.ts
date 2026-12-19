// The browser benchmark: `npm run bench:fps`. Builds the game, serves the
// build, imports each bench station and measures frames per second paused
// and at 10× over a few seconds each, in headless Chromium.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { chromium, type Page } from "@playwright/test";
import { BENCH_STATIONS, fixturePath } from "./stations";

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

// Another server on the port would be measured in its place.
if (await fetch(URL).then(() => true, () => false)) throw new Error(`port ${PORT} is in use: stop the server on it first`);
// Its own process group, so stopping it stops vite too and not just npx: a server left
// running would answer the next run's requests from whatever it was serving.
const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], { stdio: "ignore", detached: true });
let serverExited = false;
server.on("exit", () => (serverExited = true));
try {
  await waitForServer();
  const browser = await chromium.launch();
  for (const b of BENCH_STATIONS) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    // Decisions would pause the clock part way through a measurement.
    await page.addInitScript(() => localStorage.setItem("orbitwright.pauseDecisions", "off"));
    await page.goto(URL);
    await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: new RegExp(`^${b.mode}`) }).click();
    await dismiss(page);
    await page.locator('[data-speed="0"]').click();
    await page.locator("#import-file").setInputFiles({ name: b.file, mimeType: "application/json", buffer: readFileSync(fixturePath(b.file)) });
    await dismiss(page);
    for (const speed of [0, 10]) {
      await page.locator(`[data-speed="${speed}"]`).click();
      await page.waitForTimeout(500);
      const draws = async () => Number((await page.locator("#view").getAttribute("data-draws")) ?? 0);
      const drawnBefore = await draws();
      const tick = async () => Number((await page.locator("#view").getAttribute("data-tick")) ?? 0);
      const tickBefore = await tick();
      // The page's own work (#263): time its main thread spent running script and tasks, a second.
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Performance.enable");
      const metric = async (name: string) => ((await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === name)?.value ?? 0) * 1000;
      const scriptBefore = await metric("ScriptDuration");
      const taskBefore = await metric("TaskDuration");
      const times = (await frames(page)).sort((a, z) => a - z);
      const script = ((await metric("ScriptDuration")) - scriptBefore) / SECONDS;
      const task = ((await metric("TaskDuration")) - taskBefore) / SECONDS;
      await cdp.detach();
      // Ticks run a second (#263): at 10× the game wants 100.
      const tps = ((await tick()) - tickBefore) / SECONDS;
      // Station drawings made from scratch a second (#228): it should be near 0 unless the layout or what it shows changes.
      const redraws = ((await draws()) - drawnBefore) / SECONDS;
      const mean = times.reduce((a, t) => a + t, 0) / times.length;
      const at = (q: number) => (times[Math.floor(times.length * q)] as number).toFixed(1);
      console.log(`${b.name.padEnd(12)} ${speed === 0 ? "paused" : `${speed}×`.padEnd(6)}  ${(1000 / mean).toFixed(0).padStart(3)} fps  median ${at(0.5)} ms  p95 ${at(0.95)} ms  redraws ${redraws.toFixed(1)}/s  ${tps.toFixed(0)} ticks/s  page script ${script.toFixed(0)} ms/s, busy ${task.toFixed(0)} ms/s`);
    }
    await page.close();
  }
  await browser.close();
} finally {
  try {
    process.kill(-(server.pid as number));
  } catch {
    // Already gone.
  }
}
