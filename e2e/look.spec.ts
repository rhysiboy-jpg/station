// The Look (#267): Earth behind the station in the Illustrated look, the grid
// only while building, and the Look and Show labels settings.
import type { Page } from "@playwright/test";
import { createStation, saveStation } from "../src/sim";
import { palette } from "../src/view/palette";
import { expect, menu, test } from "./helpers";
import { hex, near, pixelAt, type Rgb } from "./pixels";

test.use({ look: "illustrated" });

/** Opens a sandbox station at this tick, paused. */
async function at(page: Page, tick: number): Promise<void> {
  await page.locator('[data-speed="0"]').click();
  const file = saveStation({ ...createStation(), tick });
  await page.locator("#import-file").setInputFiles({ name: "station.json", mimeType: "application/json", buffer: Buffer.from(file) });
  await expect(page.locator("#orbit-label")).toHaveText("Orbit 1");
  await page.mouse.move(5, 450); // keep the pointer off the station
}

/** An empty spot well away from the station, and the core node's middle. */
const empty = (page: Page) => pixelAt(page, 3, -4);
const station = (page: Page) => pixelAt(page, 0, 0, -8, 8);
const brightness = (rgb: Rgb) => rgb[0] + rgb[1] + rgb[2];
const view = (page: Page) => page.locator("#view");

test("Earth is drawn behind the station, darker in Eclipse, and Schematic is the plain grid", async ({ page }) => {
  await at(page, 100);
  await expect(view(page)).toHaveAttribute("data-look", "illustrated");
  const day = await empty(page);
  const core = await station(page);
  expect(near(day, palette.background, 3), `behind the station ${hex(day)}`).toBe(false);

  // In Eclipse the backdrop darkens; the station is drawn the same over it.
  await at(page, 1000);
  const night = await empty(page);
  expect(brightness(night), `day ${hex(day)}, Eclipse ${hex(night)}`).toBeLessThan(brightness(day));
  expect(await station(page)).toEqual(core);

  // Schematic: the plain background, and the station drawn just the same.
  await (await menu(page)).locator("#look").selectOption("schematic");
  await expect(view(page)).toHaveAttribute("data-look", "schematic");
  const plain = await empty(page);
  expect(near(plain, palette.background, 3), `schematic ${hex(plain)}`).toBe(true);
  expect(await station(page)).toEqual(core);
});

test("the grid shows only while building, and always under an overlay", async ({ page }) => {
  await at(page, 100);
  await expect(view(page)).toHaveAttribute("data-grid", "false");
  await page.getByRole("button", { name: /^Habitat/ }).click();
  await expect(view(page)).toHaveAttribute("data-grid", "true");
  await page.keyboard.press("Escape");
  await expect(view(page)).toHaveAttribute("data-grid", "false");

  // An overlay shows the schematic, grid and all.
  await page.keyboard.press("h");
  await expect(view(page)).toHaveAttribute("data-look", "schematic");
  await expect(view(page)).toHaveAttribute("data-grid", "true");
  await page.keyboard.press("h");
  await expect(view(page)).toHaveAttribute("data-look", "illustrated");
});

test("Look and Show labels are kept in this browser across a reload", async ({ page }) => {
  const settings = await menu(page);
  await settings.locator("#look").selectOption("schematic");
  await settings.getByLabel("Show labels").uncheck();
  await page.reload();
  await expect(page.locator("#view canvas")).toBeVisible();
  await expect(view(page)).toHaveAttribute("data-look", "schematic");
  const again = await menu(page);
  await expect(again.locator("#look")).toHaveValue("schematic");
  await expect(again.getByLabel("Show labels")).not.toBeChecked();
});
