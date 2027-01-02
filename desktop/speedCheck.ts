// How smoothly the desktop version draws on this computer, written to a file (#401). Started by check-speed.bat, never in
// play: a slow game can come from the wrong graphics card, or none, and only the player's own computer can say.
import { app, screen, type BrowserWindow } from "electron";
import { appendFile } from "node:fs/promises";
import { summary } from "./frames";

const SECONDS = 6;

const inPage = (window: BrowserWindow, code: string): Promise<unknown> => window.webContents.executeJavaScript(code);

/** How long each frame took, in milliseconds, and how long between those the game drew something new in. */
const frames = (window: BrowserWindow): Promise<{ offered: number[]; drawn: number[] }> =>
  inPage(
    window,
    `new Promise((done) => {
      const gl = WebGL2RenderingContext.prototype, draw = gl.drawElements; let drew = false;
      gl.drawElements = function (...args) { drew = true; return draw.apply(this, args); };
      const offered = [], drawn = []; let last = 0, lastDrawn = 0; const end = performance.now() + ${SECONDS * 1000};
      const frame = (now) => {
        if (last) offered.push(now - last);
        last = now;
        if (drew) { if (lastDrawn) drawn.push(now - lastDrawn); lastDrawn = now; drew = false; }
        if (now < end) requestAnimationFrame(frame); else { gl.drawElements = draw; done({ offered, drawn }); }
      };
      requestAnimationFrame(frame); })`,
  ) as Promise<{ offered: number[]; drawn: number[] }>;

const measured = async (window: BrowserWindow, where: string): Promise<string[]> => {
  const { offered, drawn } = await frames(window);
  return [`${where}, offered: ${summary(offered)}`, `${where}, drawn: ${summary(drawn)}`];
};

/** Presses the button with these words, once it's there. */
const press = (window: BrowserWindow, words: string): Promise<unknown> =>
  inPage(
    window,
    `new Promise((done, failed) => { let tries = 0; const look = () => {
      const button = [...document.querySelectorAll("button")].find((b) => b.offsetParent && b.textContent.trim().startsWith(${JSON.stringify(words)}));
      if (button) { button.click(); done(0); } else if (++tries > 100) failed(new Error("No button: " + ${JSON.stringify(words)})); else setTimeout(look, 100); };
      look(); })`,
  );

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** What there is to draw with, in words. */
export async function graphics(): Promise<string[]> {
  const info = (await Promise.race([app.getGPUInfo("complete"), wait(10_000)])) as { gpuDevice?: { active?: boolean; deviceString?: string; vendorId?: number; deviceId?: number }[]; auxAttributes?: { glRenderer?: string } } | undefined;
  const cards = (info?.gpuDevice ?? []).map((g) => `${g.deviceString || `maker ${g.vendorId?.toString(16)}, model ${g.deviceId?.toString(16)}`}${g.active ? " (in use)" : ""}`);
  const status = app.getGPUFeatureStatus();
  return [`graphics cards: ${cards.join("; ") || "none listed"}`, `drawing with: ${info?.auxAttributes?.glRenderer ?? "not known"}`, `3D: ${status.webgl}; putting it on screen: ${status.gpu_compositing}`];
}

/** Measures the title and then a new game, adds what it finds to the file, and closes the program. */
export async function checkSpeed(window: BrowserWindow, file: string, name: string): Promise<void> {
  const lines = [`== ${name}`];
  try {
    await wait(4000);
    const shown = screen.getDisplayMatching(window.getBounds());
    lines.push(`screen: ${shown.size.width}x${shown.size.height} at ${shown.displayFrequency} Hz, scaled ${shown.scaleFactor}`);
    lines.push(`window: ${await inPage(window, "`${innerWidth}x${innerHeight}, ${devicePixelRatio} dots a pixel, ${document.visibilityState}`")}`);
    lines.push(`Windows' animation effects: ${await inPage(window, '`${matchMedia("(prefers-reduced-motion: reduce)").matches ? "off, so Earth stays still on the title" : "on"}`')}`);
    lines.push(...(await graphics()));
    lines.push(...(await measured(window, "title")));
    for (const words of ["New game", "Next", "Next", "Launch", "Begin", "1×"]) await press(window, words);
    await wait(2500);
    lines.push(...(await measured(window, "playing")));
  } catch (error) {
    lines.push(`stopped: ${error instanceof Error ? error.message : String(error)}`);
  }
  await appendFile(file, `${lines.join("\r\n")}\r\n\r\n`);
  app.exit();
}
