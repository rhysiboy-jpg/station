// Building in the sandbox: placing, crew, hints, cancelling, the camera.
import { CHALLENGES, createStation } from "../src/sim";
import { carryOn, chooseSettings, clickCell, expect, importSave, openGroup, pointAt, test } from "./helpers";
import { screenPoint } from "./pixels";

test("loads, places a module, runs time and toggles an overlay", async ({ page }) => {
  await expect(page.locator("#orbit-label")).toHaveText("Orbit 1");

  // Place a habitat below the core node and give it crew.
  await page.getByRole("button", { name: /^Habitat/ }).click();
  await clickCell(page, 0, 2);
  await page.keyboard.press("Escape");
  await clickCell(page, 0, 2);
  await expect(page.locator("#inspector h2")).toHaveText("Habitat");
  await openGroup(page.locator("#inspector"), "Crew and air");
  await page.getByRole("button", { name: "One more crew" }).click();
  await expect(page.locator("#crew-total")).toHaveText("1 / 4 beds");

  // Run time at 10x: the orbit marker moves. The clock runs on its own thread (#263).
  await expect(page.locator("body")).toHaveAttribute("data-clock", "worker");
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
  await openGroup(page.locator("#inspector"), "Crew and air");
  await page.getByRole("button", { name: "One more crew" }).click();
  await expect(page.locator("#crew-total")).toHaveText("1 / 4 beds");

  // Autosave happens when the tab is hidden; a reload triggers it via pagehide.
  await carryOn(page);
  await expect(page.locator("#crew-total")).toHaveText("1 / 4 beds");
});

test("a refused action explains itself in a hint, until hints are turned off", async ({ page }) => {
  // No habitat yet, so the core node's + can't add crew.
  await clickCell(page, 0, 0);
  await openGroup(page.locator("#inspector"), "Crew and air");
  const plus = page.getByRole("button", { name: "One more crew" });
  await plus.click();
  await expect(page.locator(".hint")).toContainText("build a habitat");

  await page.locator(".hint-close").click();
  await chooseSettings(page, { Hints: "Off" });
  await plus.click();
  await expect(page.locator(".hint")).toHaveCount(0);
  await expect(page.locator("#message")).toContainText("build a habitat");
});

test("+ moves crew in from elsewhere when every bed is taken", async ({ page }) => {
  await page.getByRole("button", { name: /^Habitat/ }).click();
  await clickCell(page, 0, 2);
  await page.keyboard.press("Escape");
  await clickCell(page, 0, 2);
  await openGroup(page.locator("#inspector"), "Crew and air");
  const plus = page.getByRole("button", { name: "One more crew" });
  for (let i = 0; i < 4; i++) await plus.click();
  await expect(page.locator("#crew-total")).toHaveText("4 / 4 beds");

  // Select the core node: + now moves someone in from the habitat.
  await clickCell(page, 0, 0);
  await openGroup(page.locator("#inspector"), "Crew and air");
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

test("a solar panel needs three clear cells, and says what's in the way when it hasn't got them (#352)", async ({ page }) => {
  await page.getByRole("button", { name: /^Habitat/ }).click();
  await clickCell(page, 0, 2);
  await page.getByRole("button", { name: /^Truss segment/ }).click();
  await page.keyboard.press("r");
  await clickCell(page, 2, 0);
  // The truss's far hardpoint, facing down: clear all the way.
  await page.getByRole("button", { name: /^Solar panel/ }).click();
  await clickCell(page, 3, 1);
  await page.keyboard.press("Escape");
  for (const y of [1, 2, 3]) {
    await pointAt(page, 3, y);
    await expect(page.locator("#readout")).toContainText("Solar panel");
  }
  // One on the habitat would run into it.
  await page.getByRole("button", { name: /^Solar panel/ }).click();
  await pointAt(page, 2, 2);
  await expect(page.locator("#message")).toContainText("needs 3 clear cells straight out from its hardpoint: the solar panel there is in the way");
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
  await carryOn(page);
  await expect.poll(zoom).toBeCloseTo(0.3125, 4);
});

test("a left-drag pans without placing, and a click still places (#118)", async ({ page }) => {
  await page.getByRole("button", { name: /^Habitat/ }).click();
  const before = await screenPoint(page, 0, 2);
  // Drag from cell (0, 2) by 120 px: the view follows, and nothing is placed.
  await page.mouse.move(before.x, before.y);
  await page.mouse.down();
  await page.mouse.move(before.x + 60, before.y + 30);
  await page.mouse.move(before.x + 120, before.y + 60);
  await page.mouse.up();
  await expect.poll(async () => (await screenPoint(page, 0, 2)).x - before.x).toBeCloseTo(120, -1);
  await expect.poll(async () => (await screenPoint(page, 0, 2)).y - before.y).toBeCloseTo(60, -1);
  await expect(page.locator("#crew-total")).not.toHaveText("0 / 4 beds");
  // A click, with the habitat still in hand, places it.
  await clickCell(page, 0, 2);
  await expect(page.locator("#crew-total")).toHaveText("0 / 4 beds");
});

test("on a touchscreen, two fingers pinch to zoom and one finger pans (#118)", async ({ page }) => {
  const zoom = async () => Number(await page.locator("#view").getAttribute("data-zoom"));
  await expect.poll(zoom).toBe(1);
  const canvas = page.locator("#view canvas");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("no canvas");
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const touch = (type: string, pointerId: number, x: number, y: number) =>
    canvas.dispatchEvent(type, { pointerId, pointerType: "touch", isPrimary: pointerId === 1, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y, bubbles: true });

  // Two fingers 100 px apart spread to 200 px: about twice the zoom.
  await touch("pointerdown", 1, cx - 50, cy);
  await touch("pointerdown", 2, cx + 50, cy);
  await touch("pointermove", 1, cx - 75, cy);
  await touch("pointermove", 2, cx + 75, cy);
  await touch("pointermove", 1, cx - 100, cy);
  await touch("pointermove", 2, cx + 100, cy);
  await touch("pointerup", 1, cx - 100, cy);
  await touch("pointerup", 2, cx + 100, cy);
  await expect.poll(zoom).toBeCloseTo(2, 1);

  // One finger drags the view.
  const before = await screenPoint(page, 0, 0);
  await touch("pointerdown", 3, cx, cy);
  await touch("pointermove", 3, cx, cy + 40);
  await touch("pointermove", 3, cx, cy + 80);
  await touch("pointerup", 3, cx, cy + 80);
  await expect.poll(async () => (await screenPoint(page, 0, 0)).y - before.y).toBeCloseTo(80, -1);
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

test("the inspector's buttons act on what they say now, after it updates in place (#225)", async ({ page }) => {
  await page.getByRole("button", { name: /^Habitat/ }).click();
  await clickCell(page, 0, 2);
  await page.keyboard.press("Escape");
  await clickCell(page, 0, 2);
  // Full, + only says why; once − frees a place, the same + adds someone again.
  await openGroup(page.locator("#inspector"), "Crew and air");
  const plus = page.getByRole("button", { name: "One more crew" });
  for (let i = 1; i <= 4; i++) {
    await plus.click();
    await expect(page.locator("#crew-total")).toHaveText(`${i} / 4 beds`);
  }
  // Reopened while full, the panel is built with + only able to say why.
  await page.keyboard.press("Escape");
  await clickCell(page, 0, 2);
  await page.getByRole("button", { name: "One fewer crew" }).click();
  await expect(page.locator("#crew-total")).toHaveText("3 / 4 beds");
  await plus.click();
  await expect(page.locator("#crew-total")).toHaveText("4 / 4 beds");
});

test("keys (#225): E does nothing before wear runs, Space presses a focused button, and only keys 1 to 9 are labelled", async ({ page }) => {
  await page.keyboard.press("e");
  await expect(page.locator('[data-overlay="wear"]')).not.toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#panel kbd", { hasText: /^10$/ })).toHaveCount(0);
  // Space on a focused button presses it, and leaves the clock alone.
  await page.getByRole("button", { name: /^Habitat/ }).click();
  await clickCell(page, 0, 2);
  await page.keyboard.press("Escape");
  await clickCell(page, 0, 2);
  const speed = await page.locator('[data-speed][aria-pressed="true"]').getAttribute("data-speed");
  await openGroup(page.locator("#inspector"), "Crew and air");
  await page.getByRole("button", { name: "One more crew" }).focus();
  await page.keyboard.press(" ");
  await expect(page.locator("#crew-total")).toHaveText("1 / 4 beds");
  await expect(page.locator(`[data-speed="${speed}"]`)).toHaveAttribute("aria-pressed", "true");
});

test("a challenge's result is read out over the game, and Enter puts it away (#363)", async ({ page }) => {
  // One that has gone without what it asks for as long as it can.
  const { id, holds } = CHALLENGES[0]!;
  await importSave(page, { ...createStation(), challenge: { id, startTick: 0, downlinkedAtStart: 0, lapses: holds.map(() => 1000), outcome: "running", endedTick: null, failedBecause: null } });
  const result = page.getByRole("alertdialog", { name: "Challenge failed" });
  await expect(result).toBeFocused();
  // A key meant for the game doesn't put it away unread.
  await page.keyboard.press(" ");
  await expect(result).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(result).toBeHidden();
  // And time goes on.
  const tick = () => page.locator("#view").getAttribute("data-tick").then(Number);
  const read = await tick();
  await expect.poll(tick).toBeGreaterThan(read);
});

test("the part readout follows the view when it pans, and keeps on screen (#225)", async ({ page }) => {
  const readout = page.locator("#readout");
  await pointAt(page, 0, 0);
  await expect(readout).toContainText("Core node");
  // The view pans under a still pointer: the readout goes with what's now beneath it.
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  await expect(readout).toBeHidden();
  // Over a module at the bottom of the window, the card stays inside it.
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
  const view = page.viewportSize();
  if (!view) throw new Error("no viewport");
  const at = await screenPoint(page, 0, 0);
  const steps = Math.floor((view.height - 20 - at.y) / 96);
  for (let i = 0; i < steps; i++) await page.keyboard.press("ArrowUp");
  await pointAt(page, 0, 0, 0, 18);
  await expect(readout).toBeVisible();
  const card = await readout.boundingBox();
  expect((card?.y ?? 0) + (card?.height ?? 0)).toBeLessThanOrEqual(view.height);
});
