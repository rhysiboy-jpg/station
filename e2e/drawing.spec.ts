// The view is drawn only when something on screen changes (#317): paused and
// left alone, the game asks the graphics card for nothing.
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";
import { createCampaign, createStation, saveStation, type Station } from "../src/sim";
import { carryOn, chooseSettings, expect, importSave, load, newGame, openPause, pressed, resume, test } from "./helpers";

/** Counts what's asked of the graphics card, from before the page opens. */
test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    const w = window as unknown as { drawCalls: number };
    w.drawCalls = 0;
    const gl = WebGL2RenderingContext.prototype;
    for (const name of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"] as const) {
      const real = gl[name] as (...args: unknown[]) => void;
      (gl as unknown as Record<string, unknown>)[name] = function (this: unknown, ...args: unknown[]) {
        w.drawCalls += 1;
        return real.apply(this, args);
      };
    }
  });
});

const drawCalls = (page: Page) => page.evaluate(() => (window as unknown as { drawCalls: number }).drawCalls);
/** Draw calls over the next 30 frames. */
async function over30Frames(page: Page): Promise<number> {
  const before = await drawCalls(page);
  await page.evaluate(async () => {
    for (let i = 0; i < 30; i++) await new Promise((r) => requestAnimationFrame(r));
  });
  return (await drawCalls(page)) - before;
}

for (const look of ["schematic", "illustrated"] as const) {
  test.describe(look, () => {
    test.use({ look });
    test("paused and left alone, nothing is drawn; anything that changes the view is", async ({ page }) => {
      await page.locator('[data-speed="0"]').click();
      const file = saveStation({ ...createStation(), tick: 100 });
      await importSave(page, file);
      await expect(page.locator("#orbit-label")).toHaveText("Orbit 1");
      await page.mouse.move(700, 200);
      // Earth's pictures finish loading while paused, and it's drawn without a touch.
      if (look === "illustrated") await expect(page.locator("#view")).toHaveAttribute("data-earth", "ready", { timeout: 20_000 });
      await expect.poll(() => over30Frames(page), { timeout: 15_000 }).toBe(0);

      const draws = async (what: string, act: () => Promise<unknown>) => {
        const before = await drawCalls(page);
        await act();
        await expect.poll(() => drawCalls(page), { message: what }).toBeGreaterThan(before);
        await expect.poll(() => over30Frames(page), { message: `after ${what}`, timeout: 15_000 }).toBe(0);
      };
      await draws("zooming", () => page.mouse.wheel(0, -300));
      await draws("hovering", () => page.mouse.move(700, 450));
      await draws("an overlay", () => page.locator('[data-overlay="power"]').click());
      await draws("the overlay going", () => page.locator('[data-overlay="power"]').click());
      await draws("resizing", () => page.setViewportSize({ width: 1300, height: 850 }));
      await draws("the look", () => chooseSettings(page, { Look: look === "schematic" ? "Illustrated" : "Schematic" }));
      // Running, it's drawn again: one frame shows it, and 30 of the whole Earth take a slow machine most of a minute.
      const goesOn = async (what: string) => {
        const before = await drawCalls(page);
        await expect.poll(() => drawCalls(page), { message: what, timeout: 15_000 }).toBeGreaterThan(before);
      };
      await page.locator('[data-speed="1"]').click();
      await goesOn("running");
      // Nor is anything drawn under the Pause screen (#360), and the game goes on after it.
      await openPause(page);
      await expect.poll(() => over30Frames(page), { message: "under the Pause screen", timeout: 15_000 }).toBe(0);
      await resume(page);
      await goesOn("running again");
    });
  });
}

test("with motion reduced, what blinks holds steady and isn't drawn over and over (#361)", async ({ page }) => {
  // A module in red, and a spacecraft waiting, so the free docking ports are ringed.
  const base = createCampaign(7);
  const lifeSupport = base.modules.find((m) => m.type === "life-support") as Station["modules"][number];
  const campaign = { ...(base.campaign as NonNullable<Station["campaign"]>), arrivals: [{ id: 1, module: "crew-vehicle" as const, crew: 1 }], nextArrivalId: 2 };
  await load(page, { ...base, campaign, temperature: { ...base.temperature, [lifeSupport.id]: 33 } }, "blinking.json");
  await page.getByRole("dialog", { name: "Dock the new crew's escape vehicle" }).getByRole("button", { name: "Later" }).click();
  await page.locator('[data-speed="0"]').click();
  const settles = () => expect.poll(() => over30Frames(page), { timeout: 15_000 });
  await settles().toBeGreaterThan(0);
  await chooseSettings(page, { Motion: "Reduced" });
  await settles().toBe(0);
  await chooseSettings(page, { Motion: "Same as device" });
  await settles().toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await settles().toBe(0);
});

test.describe("Earth's pictures", () => {
  const PICTURES = /\/assets\/(day|night|clouds|water)(-low)?-[^/]*\.(jpg|png)$/;
  /** The pictures downloaded so far, by name. */
  function downloads(page: Page): string[] {
    const names: string[] = [];
    page.on("request", (r) => {
      const m = PICTURES.exec(new URL(r.url()).pathname);
      if (m) names.push(`${m[1]}${m[2] ?? ""}`);
    });
    return names;
  }

  test("load once, for the title (#356), smaller at Low, and finer ones are swapped in without Earth disappearing (#319)", async ({ page, context }) => {
    await chooseSettings(page, { "Earth detail": "Low" });
    // Watched from the start of a reload.
    const got = downloads(page);
    await carryOn(page);
    await page.locator('[data-speed="0"]').click();
    await expect.poll(() => [...got].sort()).toEqual(["clouds-low", "day-low", "night", "water"]);
    await expect.poll(() => over30Frames(page), { timeout: 15_000 }).toBe(0);

    // The Illustrated look shows the ones the title had.
    await chooseSettings(page, { Look: "Illustrated" });
    await expect(page.locator("#view")).toHaveAttribute("data-earth", "ready", { timeout: 20_000 });
    expect(got).toHaveLength(4);

    // Up to High: Earth stays where it is until the finer pictures come.
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await context.route(/\/assets\/clouds-[^l][^/]*\.jpg$/, async (route) => {
      await held;
      await route.continue();
    });
    const at = { x: 330, y: 700, width: 60, height: 60 };
    const plain = await page.screenshot({ clip: at });
    await chooseSettings(page, { "Earth detail": "High" });
    await expect.poll(() => got.includes("day")).toBe(true);
    await over30Frames(page);
    // Drawn sharper already, from the pictures it has: not the bare background.
    const mean = (png: Buffer) => {
      const { data } = PNG.sync.read(png);
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += data[i]! + data[i + 1]! + data[i + 2]!;
      return sum / (data.length / 4);
    };
    expect(Math.abs(mean(await page.screenshot({ clip: at })) - mean(plain))).toBeLessThan(15);
    const before = await drawCalls(page);
    release();
    await expect.poll(() => drawCalls(page), { timeout: 20_000 }).toBeGreaterThan(before);
    await expect.poll(() => over30Frames(page), { timeout: 15_000 }).toBe(0);
    expect(got).toContain("clouds");
  });

  test("Earth detail changed while they're still coming keeps the two both levels use, and Earth appears (#359)", async ({ page, context }) => {
    // High's come after Low is chosen, and Low's after High's have been let go.
    const hold = async (which: RegExp) => {
      let release = () => {};
      const held = new Promise<void>((done) => (release = done));
      await context.route(which, async (route) => {
        await held;
        await route.continue();
      });
      return release;
    };
    const high = await hold(/\/assets\/day-(?!low)[^/]*\.jpg$/);
    const low = await hold(/\/assets\/day-low-[^/]*\.jpg$/);
    await page.reload();
    const askedForLow = page.waitForRequest(/\/assets\/day-low-/);
    await chooseSettings(page, { "Earth detail": "Low", Look: "Illustrated" });
    await askedForLow;
    const highCame = page.waitForEvent("requestfinished", (r) => /\/assets\/day-(?!low)/.test(r.url()));
    high();
    await highCame;
    await page.waitForTimeout(1000);
    low();
    await newGame(page, "Sandbox");
    await expect(page.locator("#view")).toHaveAttribute("data-earth", "ready", { timeout: 20_000 });
  });
});

test.describe("Earth behind a busy station", () => {
  test.use({ look: "illustrated" });
  test("moves on every frame, those where the crew move too", async ({ page }) => {
    await importSave(page, readFileSync("bench/fixtures/sandbox100.json", "utf8"));
    const view = page.locator("#view");
    await expect(view).toHaveAttribute("data-earth", "ready", { timeout: 20_000 });
    await page.locator('[data-speed="1"]').click();
    await pressed(page, 1);
    // Small, so a machine with no graphics card draws enough frames.
    await page.setViewportSize({ width: 360, height: 240 });
    await expect(view).toHaveAttribute("data-earth-moment", /./);
    const stood = await view.evaluate(async (el) => {
      const frames = 60;
      let still = 0;
      let before = "";
      for (let i = 0; i < frames; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        if (el.dataset.earthMoment === before) still += 1;
        before = el.dataset.earthMoment!;
      }
      return still / frames;
    });
    // It stood still in half of them when it was left out of the frames the crew moved in (#417).
    expect(stood).toBeLessThan(0.15);
  });
});
