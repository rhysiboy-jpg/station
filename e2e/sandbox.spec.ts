// Building in the sandbox: placing, crew, hints, cancelling, the camera.
import { clickCell, expect, pointAt, test } from "./helpers";
import { screenPoint } from "./pixels";

test("loads, places a module, runs time and toggles an overlay", async ({ page }) => {
  await expect(page.locator("#orbit-label")).toHaveText("Orbit 1");

  // Place a habitat below the core node and give it crew.
  await page.getByRole("button", { name: /^Habitat/ }).click();
  await clickCell(page, 0, 2);
  await page.keyboard.press("Escape");
  await clickCell(page, 0, 2);
  await expect(page.locator("#inspector h2")).toHaveText("Habitat");
  await page.getByRole("button", { name: "One more crew" }).click();
  await expect(page.locator("#crew-total")).toHaveText("1 / 4 beds");

  // Run time at 10x: the orbit marker moves.
  const marker = page.locator("#orbit-marker");
  const before = await marker.evaluate((el) => (el as HTMLElement).style.left);
  await page.getByRole("button", { name: "10×" }).click();
  await expect.poll(async () => marker.evaluate((el) => (el as HTMLElement).style.left), { timeout: 10_000 }).not.toBe(before);

  // Toggle the heat overlay on and off.
  const heat = page.locator('[data-overlay="heat"]');
  await page.keyboard.press("h");
  await expect(heat).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("h");
  await expect(heat).toHaveAttribute("aria-pressed", "false");
});

test("keeps the station across a reload", async ({ page }) => {
  await page.getByRole("button", { name: /^Habitat/ }).click();
  await clickCell(page, 0, 2);
  await page.keyboard.press("Escape");
  await clickCell(page, 0, 2);
  await page.getByRole("button", { name: "One more crew" }).click();
  await expect(page.locator("#crew-total")).toHaveText("1 / 4 beds");

  // Autosave happens when the tab is hidden; a reload triggers it via pagehide.
  await page.reload();
  await expect(page.locator("#crew-total")).toHaveText("1 / 4 beds");
  await expect(page.locator("#message")).toContainText("restored");
});

test("a refused action explains itself in a hint, until hints are turned off", async ({ page }) => {
  // No habitat yet, so the core node's + can't add crew.
  await clickCell(page, 0, 0);
  const plus = page.getByRole("button", { name: "One more crew" });
  await plus.click();
  await expect(page.locator(".hint")).toContainText("build a habitat");

  await page.locator(".hint-close").click();
  await page.getByLabel("Show hints").uncheck();
  await plus.click();
  await expect(page.locator(".hint")).toHaveCount(0);
  await expect(page.locator("#message")).toContainText("build a habitat");
});

test("+ moves crew in from elsewhere when every bed is taken", async ({ page }) => {
  await page.getByRole("button", { name: /^Habitat/ }).click();
  await clickCell(page, 0, 2);
  await page.keyboard.press("Escape");
  await clickCell(page, 0, 2);
  const plus = page.getByRole("button", { name: "One more crew" });
  for (let i = 0; i < 4; i++) await plus.click();
  await expect(page.locator("#crew-total")).toHaveText("4 / 4 beds");

  // Select the core node: + now moves someone in from the habitat.
  await clickCell(page, 0, 0);
  await page.getByRole("button", { name: "One more crew" }).click();
  await expect(page.locator(".crew-control")).toContainText("1 / 2");
  await expect(page.locator("#crew-total")).toHaveText("4 / 4 beds");
});

test("placing something can be cancelled: the Cancel button, Esc, or a right-click", async ({ page }) => {
  const chip = page.locator("#tool-chip");
  await page.getByRole("button", { name: /Radiator/ }).click();
  await expect(chip).toContainText("Fitting a radiator");
  await chip.getByRole("button", { name: "Cancel" }).click();
  await expect(chip).toBeHidden();

  await page.getByRole("button", { name: /^Habitat/ }).click();
  await expect(chip).toContainText("Placing a habitat");
  await page.keyboard.press("Escape");
  await expect(chip).toBeHidden();

  await page.getByRole("button", { name: /Radiator/ }).click();
  const box = await page.locator("#view canvas").boundingBox();
  if (!box) throw new Error("no canvas");
  await page.mouse.click(box.x + box.width / 2 + 200, box.y + box.height / 2 + 150, { button: "right" });
  await expect(chip).toBeHidden();
});

// The docking node and escape vehicle in the sandbox (#72).

test("in the sandbox, a docking node and an escape vehicle at its docking port", async ({ page }) => {
  await page.getByRole("button", { name: /^Docking node/ }).click();
  await clickCell(page, 0, -1);
  await page.getByRole("button", { name: /^Escape vehicle/ }).click();
  await page.keyboard.press("r");
  await page.keyboard.press("r");
  await clickCell(page, 1, -1);
  await page.keyboard.press("Escape");
  await pointAt(page, 1, -1);
  await expect(page.locator("#readout")).toContainText("Escape vehicle");
  await pointAt(page, 0, -1, -21, 0);
  await expect(page.locator("#readout")).toContainText("Docking port · free");
});

// Zoom (#73).

test("zooms with the wheel about the pointer, and with + and − keys, within limits, kept across a reload", async ({ page }) => {
  const zoom = async () => Number(await page.locator("#view").getAttribute("data-zoom"));
  await expect.poll(zoom).toBe(1);

  // The wheel, over cell (2, 0): that cell stays under the pointer.
  const before = await screenPoint(page, 2, 0);
  await page.mouse.move(before.x, before.y);
  await page.mouse.wheel(0, -300);
  await expect.poll(zoom).toBeGreaterThan(1);
  const after = await screenPoint(page, 2, 0);
  expect(Math.abs(after.x - before.x)).toBeLessThan(2);
  expect(Math.abs(after.y - before.y)).toBeLessThan(2);

  // Keys: out, out, out... never below 25%.
  for (let i = 0; i < 12; i++) await page.keyboard.press("-");
  await expect.poll(zoom).toBe(0.25);
  await page.keyboard.press("+");
  await expect.poll(zoom).toBeCloseTo(0.3125, 4);
  await page.reload();
  await expect.poll(zoom).toBeCloseTo(0.3125, 4);
});

test("F fits the whole station, and building works when zoomed out", async ({ page }) => {
  const zoom = async () => Number(await page.locator("#view").getAttribute("data-zoom"));
  // Zoomed out to about half: place a habitat south of the core node, by clicking its cell.
  for (let i = 0; i < 3; i++) await page.keyboard.press("-");
  await expect.poll(zoom).toBeCloseTo(0.512, 3);
  await page.getByRole("button", { name: /^Habitat/ }).click();
  await clickCell(page, 0, 2);
  await expect(page.locator("#crew-total")).toHaveText("0 / 4 beds");
  await page.keyboard.press("Escape");

  // F frames the station: zoom changes, and the station's middle comes to the view's centre.
  await page.keyboard.press("f");
  await expect.poll(zoom).not.toBeCloseTo(0.512, 3);
  const box = await page.locator("#view").boundingBox();
  const middle = await screenPoint(page, 0.5, 1.5);
  if (!box) throw new Error("no view");
  // Within a few pixels: the fit centres on whole cells.
  expect(Math.abs(middle.x - (box.x + box.width / 2))).toBeLessThan(30);
  expect(Math.abs(middle.y - (box.y + box.height / 2))).toBeLessThan(30);
});
