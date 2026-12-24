// Pixel tests for what's drawn on the canvas: a grid cell mapped to screen
// pixels at the current camera and zoom (the view publishes where grid (0, 0)
// is and the zoom), and the colour of one pixel there read from a screenshot.
// Sample the middle of shapes, not their edges, and compare with a tolerance.
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";

/** Grid cell size in screen pixels at 100% zoom. */
export const CELL = 48;

export type Rgb = [number, number, number];

/**
 * The colour of the screen pixel at an offset (in pixels) from the centre of
 * grid cell (gx, gy). The pixel covers [x, x + 1) × [y, y + 1) from that point.
 */
export async function pixelAt(page: Page, gx: number, gy: number, dx = 0, dy = 0): Promise<Rgb> {
  const point = await screenPoint(page, gx, gy, dx, dy);
  const x = Math.floor(point.x);
  const y = Math.floor(point.y);
  const png = PNG.sync.read(await page.screenshot({ clip: { x, y, width: 1, height: 1 } }));
  return [png.data[0] ?? 0, png.data[1] ?? 0, png.data[2] ?? 0];
}

/**
 * Where on screen an offset (in unzoomed pixels) from the centre of grid cell
 * (gx, gy) is, at the view's current camera and zoom.
 */
export async function screenPoint(page: Page, gx: number, gy: number, dx = 0, dy = 0): Promise<{ x: number; y: number }> {
  // The view publishes its camera when it draws: after a pan or a zoom, wait for that frame.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const box = await page.locator("#view").boundingBox();
  if (!box) throw new Error("no view");
  const data = await page.locator("#view").evaluate((el) => ({ ...(el as HTMLElement).dataset }));
  const zoom = Number(data.zoom ?? 1);
  // Before the first frame: (0, 0)'s corner half a cell up and left of the centre.
  const originX = data.originX === undefined ? box.width / 2 - CELL / 2 : Number(data.originX);
  const originY = data.originY === undefined ? box.height / 2 - CELL / 2 : Number(data.originY);
  return { x: box.x + originX + ((gx + 0.5) * CELL + dx) * zoom, y: box.y + originY + ((gy + 0.5) * CELL + dy) * zoom };
}

/** Whether a colour is within `tolerance` of a 0xRRGGBB colour on every channel. */
export function near(rgb: Rgb, hex: number, tolerance = 40): boolean {
  const want = [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff];
  return rgb.every((v, i) => Math.abs(v - (want[i] ?? 0)) <= tolerance);
}

/** A readable form for failure messages. */
export const hex = (rgb: Rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
