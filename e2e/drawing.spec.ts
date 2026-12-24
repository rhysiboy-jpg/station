// The view is drawn only when something on screen changes (#317): paused and
// left alone, the game asks the graphics card for nothing.
import type { Page } from "@playwright/test";
import { createStation } from "../src/sim";
import { expect, menu, test } from "./helpers";
import { saveStation } from "../src/sim";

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
