// The game carries on when part of it doesn't load (#316): the simulation's
// thread, or one of Earth's pictures.
import { palette } from "../src/view/palette";
import { clickCell, expect, test } from "./helpers";
import { near, pixelAt } from "./pixels";

const WORKER = "**/sim.worker*.js";

test.describe("the simulation's thread", () => {
  for (const [how, broken] of [
    ["doesn't load", null],
    ["fails while running", "self.onmessage = (e) => { if (e.data.type === 'speed' && e.data.speed > 0) throw new Error('broken'); };"],
  ] as const) {
    test.describe(how, () => {
      // Before the page opens, so the worker's script is caught.
      test.beforeEach(async ({ context }) => {
        await context.route(WORKER, (route) => (broken === null ? route.abort() : route.fulfill({ contentType: "text/javascript", body: broken })));
      });
      test("the clock runs on the page and commands still work", async ({ page }) => {
        await page.locator('[data-speed="1"]').click();
        await expect(page.locator("body")).toHaveAttribute("data-clock", "page");
        await expect(page.locator("#message")).toContainText("background thread");
        await expect.poll(async () => Number(await page.locator("#view").getAttribute("data-tick"))).toBeGreaterThan(5);
        await clickCell(page, 0, 0);
        await expect(page.locator("#inspector")).toContainText("Core node");
      });
    });
  }
});

test.describe("Earth's pictures", () => {
  test.use({ look: "illustrated" });
  test.beforeEach(async ({ context }) => {
    await context.route("**/clouds*.jpg", (route) => route.abort());
  });
  test("with the cloud picture missing, Earth is still drawn", async ({ page }) => {
    await page.locator('[data-speed="0"]').click();
    await expect(page.locator("#view")).toHaveAttribute("data-earth", "ready", { timeout: 20_000 });
    expect(near(await pixelAt(page, 3, -4), palette.background, 3)).toBe(false);
  });
});
