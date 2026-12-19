// Spike runner: `vite-node bench/worker/run.ts`. Frames a second and ticks a second, with the simulation
// inline (the game today) or on a worker, at 10× and 100×, in headless Chromium.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { fixturePath } from "../stations";

const PORT = 4198;
const URL = `http://localhost:${PORT}/`;
const SECONDS = 5;
const files = process.argv.slice(2).length ? process.argv.slice(2) : ["sandbox50.json", "sandbox100.json"];

if (await fetch(URL).then(() => true, () => false)) throw new Error(`port ${PORT} is in use: stop the server on it first`);
// Its own process group, so stopping it stops vite too and not just npx: a server left
// running would answer the next run's requests from whatever it was serving.
const server = spawn("npx", ["vite", "bench/worker", "--port", String(PORT), "--strictPort"], { stdio: "ignore", detached: true });
let serverExited = false;
server.on("exit", () => (serverExited = true));
try {
  for (let i = 0; ; i++) {
    if (serverExited) throw new Error(`the server stopped: is port ${PORT} in use?`);
    try { if ((await fetch(URL)).ok) break; } catch { /* not yet */ }
    if (i > 200) throw new Error("no server");
    await new Promise((r) => setTimeout(r, 100));
  }
  const browser = await chromium.launch();
  for (const file of files) {
    const save = readFileSync(file.includes("/") ? file : fixturePath(file), "utf8");
    for (const speed of [10, 100]) {
      for (const mode of ["inline", "worker"] as const) {
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
        page.on("pageerror", (e) => console.log("page error", e.message));
        await page.goto(URL);
        await page.waitForFunction(() => window.spike !== undefined);
        await page.evaluate(([s, m, v]) => window.spike.start(s as string, m as "inline", v as number), [save, mode, speed * 10]);
        await page.waitForTimeout(1500);
        const r = await page.evaluate((seconds) => new Promise<{ times: number[]; ticks: number }>((done) => {
          const times: number[] = [];
          const t0 = window.spike.ticks();
          let last = performance.now();
          const end = last + seconds * 1000;
          const f = (t: number) => { times.push(t - last); last = t; if (t < end) requestAnimationFrame(f); else done({ times, ticks: window.spike.ticks() - t0 }); };
          requestAnimationFrame(f);
        }), SECONDS);
        const times = r.times.sort((a, z) => a - z);
        const mean = times.reduce((a, t) => a + t, 0) / times.length;
        const p95 = times[Math.floor(times.length * 0.95)] as number;
        console.log(`${file.split("/").pop()!.padEnd(16)} ${String(speed).padStart(3)}×  ${mode.padEnd(6)}  ${(1000 / mean).toFixed(0).padStart(3)} fps  p95 ${p95.toFixed(1)} ms  ${(r.ticks / SECONDS).toFixed(0).padStart(5)} ticks/s (wanted ${speed * 10})`);
        await page.close();
      }
    }
  }
  await browser.close();
} finally {
  try {
    process.kill(-(server.pid as number));
  } catch {
    // Already gone.
  }
}
