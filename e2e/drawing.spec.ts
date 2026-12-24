// The view is drawn only when something on screen changes (#317): paused and
// left alone, the game asks the graphics card for nothing.
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";
import { createStation, saveStation } from "../src/sim";
import { expect, menu, test } from "./helpers";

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
      const file = Buffer.from(saveStation({ ...createStation(), tick: 100 }));
      await page.locator("#import-file").setInputFiles({ name: "station.json", mimeType: "application/json", buffer: file });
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
      await draws("the look", async () => (await menu(page)).locator("#look").selectOption(look === "schematic" ? "illustrated" : "schematic"));
      await page.locator('[data-speed="1"]').click();
      expect(await over30Frames(page)).toBeGreaterThan(0);
    });
  });
}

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

  test("load only once Earth is about to show, and smaller at Low, swapped without Earth disappearing (#319)", async ({ page, context }) => {
    // Watched from the start of a reload, in the Schematic look.
    const got = downloads(page);
    await page.reload();
    await expect(page.locator("#view canvas")).toBeVisible();
    await page.locator('[data-speed="0"]').click();
    await expect.poll(() => over30Frames(page), { timeout: 15_000 }).toBe(0);
    expect(got).toEqual([]);

    const settings = await menu(page);
    await settings.locator("#earth-detail").selectOption("low");
    await settings.locator("#look").selectOption("illustrated");
    await expect(page.locator("#view")).toHaveAttribute("data-earth", "ready", { timeout: 20_000 });
    expect([...got].sort()).toEqual(["clouds-low", "day-low", "night", "water"]);

    // Up to High: Earth stays where it is until the finer pictures come.
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await context.route(/\/assets\/clouds-[^l][^/]*\.jpg$/, async (route) => {
      await held;
      await route.continue();
    });
    const at = { x: 330, y: 700, width: 60, height: 60 };
    const plain = await page.screenshot({ clip: at });
    await settings.locator("#earth-detail").selectOption("high");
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
});
