// Canvas pixels: what is drawn, sampled at the starting camera.
import {
  advance,
  createCampaign,
  DOCKING_TICKS,
  type Station,
} from "../src/sim";
import { palette } from "../src/view/palette";
import { clickCell, closeBriefing, expect, load, test } from "./helpers";
import { hex, near, pixelAt } from "./pixels";
import { play } from "./scenarios";

test.use({ start: "start screen" });

// Clearer ports (#66): checked by sampling pixels at the starting camera.

test("in a campaign, docking ports are pink rings, and a hatch is drawn apart from a truss joint", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await page.mouse.move(5, 450); // keep the pointer off the station

  // The hub's free east docking port: the top of its ring, 24 px east of the hub's centre.
  const ring = await pixelAt(page, 0, 0, 24, -6);
  expect(near(ring, palette.dockingPort), `docking ring ${hex(ring)}`).toBe(true);
  // The hub's west docking port, joined to the escape vehicle: pink too.
  const joinedRing = await pixelAt(page, 0, 0, -25, -6);
  expect(near(joinedRing, palette.dockingPort), `joined docking ring ${hex(joinedRing)}`).toBe(true);

  // In the gap between the hub and the habitat (a hatch: two thin lines), the middle is dark.
  const hatch = await pixelAt(page, 0, 0, 0, 23);
  expect(near(hatch, palette.background, 30), `hatch gap ${hex(hatch)}`).toBe(true);
  // Between the hub and the truss (a truss joint: one solid bar), it's the joined colour.
  const truss = await pixelAt(page, 0, 0, 0, -24);
  expect(near(truss, palette.portJoined), `truss joint ${hex(truss)}`).toBe(true);
});

test("in a campaign, a docking module fills from its docking side, and its inspector says how long is left", async ({ page }) => {
  // A lab half-way through docking below the life support module (joined at its north port).
  const base = createCampaign(7);
  const waiting = { ...base, campaign: { ...(base.campaign as NonNullable<Station["campaign"]>), arrivals: [{ id: 1, module: "lab" as const }], nextArrivalId: 2 } };
  await load(page, advance(play(waiting, { type: "dock", arrivalId: 1, position: { x: 1, y: 6 }, rotation: 0 }), DOCKING_TICKS / 2), "halfdock.json");
  await page.locator('[data-speed="0"]').click();
  await page.mouse.move(5, 450);

  // The top half (its docking side) is filled; the bottom half isn't.
  const filled = await pixelAt(page, 1, 6, 10, -2);
  const empty = await pixelAt(page, 1, 7, 10, 12);
  expect(filled[2] - empty[2], `filled ${hex(filled)} empty ${hex(empty)}`).toBeGreaterThan(30);
  expect(near(filled, palette.progressFill, 110), `filled ${hex(filled)}`).toBe(true);

  await clickCell(page, 1, 6);
  await expect(page.locator("#inspector")).toContainText(/Docking · 5\d% · \d+s left at 1×/);
});
