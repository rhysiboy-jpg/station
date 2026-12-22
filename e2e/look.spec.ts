// The Look (#267, #268): Earth behind the station and modules drawn as hardware
// in the Illustrated look, the grid only while building, an overlay crossfading
// to the schematic, the Look and Show labels settings, and a storm over a
// launch site held for weather (#286), the stars only at night (#290), and
// equipment as hardware (#269), and crew as figures (#270).
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";
import { advance, applyCommand, createCampaign, createStation, saveStation, type Command, type Station } from "../src/sim";
import { crewScene, type CrewFigure } from "../src/view/crewLook";
import { CELL } from "../src/view/geometry";
import { hardware, network, palette } from "../src/view/palette";
import { expect, menu, test } from "./helpers";
import { hex, near, pixelAt, screenPoint, type Rgb } from "./pixels";

test.use({ look: "illustrated" });

const view = (page: Page) => page.locator("#view");

/** Opens a sandbox station at this tick, paused. */
async function at(page: Page, tick: number): Promise<void> {
  await page.locator('[data-speed="0"]').click();
  const file = saveStation({ ...createStation(), tick });
  await page.locator("#import-file").setInputFiles({ name: "station.json", mimeType: "application/json", buffer: Buffer.from(file) });
  await expect(page.locator("#orbit-label")).toHaveText("Orbit 1");
  await page.mouse.move(5, 450); // keep the pointer off the station
  // Earth's pictures load once, then it's drawn behind the station.
  if ((await view(page).getAttribute("data-look")) === "illustrated") await expect(view(page)).toHaveAttribute("data-earth", "ready", { timeout: 15_000 });
}

/** An empty spot well away from the station, the core node's hull where it's cut through, and its deck, clear of its label and rack. */
const empty = (page: Page) => pixelAt(page, 3, -4);
const station = (page: Page) => pixelAt(page, 0, 0, -19, 12);
const deck = (page: Page) => pixelAt(page, 0, 0, -10, 12);
const brightness = (rgb: Rgb) => rgb[0] + rgb[1] + rgb[2];

test("Earth is drawn behind the station, darker in Eclipse, and Schematic is the plain grid", async ({ page }) => {
  await at(page, 100);
  await expect(view(page)).toHaveAttribute("data-look", "illustrated");
  const day = await empty(page);
  const core = await station(page);
  const room = await deck(page);
  expect(near(day, palette.background, 3), `behind the station ${hex(day)}`).toBe(false);

  // In Eclipse the backdrop and the hull darken, and the rooms light up (#270).
  await at(page, 1000);
  const night = await empty(page);
  expect(brightness(night), `day ${hex(day)}, Eclipse ${hex(night)}`).toBeLessThan(brightness(day));
  expect(brightness(await station(page))).toBeLessThan(brightness(core) * 0.75);
  expect(brightness(await deck(page))).toBeGreaterThan(brightness(room) * 1.1);

  // The station is hardware: the core node's hull is thermal blanket.
  expect(near(core, hardware.blanket, 30), `core node hull ${hex(core)}`).toBe(true);

  // Schematic: the plain background, and the station as a blueprint.
  await (await menu(page)).locator("#look").selectOption("schematic");
  await expect(view(page)).toHaveAttribute("data-look", "schematic");
  const plain = await empty(page);
  expect(near(plain, palette.background, 3), `schematic ${hex(plain)}`).toBe(true);
  const blueprint = await deck(page);
  expect(near(blueprint, palette.moduleFill, 30), `schematic core node ${hex(blueprint)}`).toBe(true);
});

test("an overlay crossfades to the schematic, at once when motion is reduced (#268)", async ({ page }) => {
  await at(page, 100);
  expect(near(await station(page), hardware.blanket, 30)).toBe(true);
  // The heat overlay: the station turns schematic over about 150 ms.
  await page.keyboard.press("h");
  await expect(view(page)).toHaveAttribute("data-crossfade", "150");
  await expect.poll(async () => near(await station(page), hardware.blanket, 30)).toBe(false);
  // And back.
  await page.keyboard.press("h");
  await expect.poll(async () => near(await station(page), hardware.blanket, 30)).toBe(true);

  // Asking for reduced motion makes the change instant.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.keyboard.press("h");
  await expect(view(page)).toHaveAttribute("data-crossfade", "0");
  expect(near(await station(page), hardware.blanket, 30)).toBe(false);
});

test("a part's preview is a schematic outline, with the grid showing (#268)", async ({ page }) => {
  await at(page, 100);
  const before = await pixelAt(page, 0, 3, -10, 0);
  await page.getByRole("button", { name: /^Habitat/ }).click();
  const spot = await screenPoint(page, 0, 3);
  await page.mouse.move(spot.x, spot.y);
  await expect(view(page)).toHaveAttribute("data-grid", "true");
  // The preview is drawn there as a placement outline, not as hardware.
  await expect.poll(async () => hex(await pixelAt(page, 0, 3, -10, 0))).not.toBe(hex(before));
  const preview = await pixelAt(page, 0, 3, -10, 0);
  expect(near(preview, hardware.blanket, 60), `preview ${hex(preview)}`).toBe(false);
  expect(near(preview, hardware.blanketShade, 60), `preview ${hex(preview)}`).toBe(false);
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

test("Look, Earth detail and Show labels are kept in this browser across a reload", async ({ page }) => {
  const settings = await menu(page);
  await settings.locator("#earth-detail").selectOption("low");
  await settings.locator("#look").selectOption("schematic");
  await settings.getByLabel("Show labels").uncheck();
  await page.reload();
  await expect(page.locator("#view canvas")).toBeVisible();
  await expect(view(page)).toHaveAttribute("data-look", "schematic");
  const again = await menu(page);
  await expect(again.locator("#look")).toHaveValue("schematic");
  await expect(again.locator("#earth-detail")).toHaveValue("low");
  await expect(again.getByLabel("Show labels")).not.toBeChecked();
});

test("at low Earth detail, Earth is still drawn behind the station (#288)", async ({ page }) => {
  await at(page, 100);
  const high = await empty(page);
  const settings = await menu(page);
  await settings.locator("#earth-detail").selectOption("low");
  await settings.locator("summary").click();
  await page.mouse.move(5, 450);
  await page.waitForTimeout(300);
  const low = await empty(page);
  expect(near(low, palette.background, 3), `low detail ${hex(low)}`).toBe(false);
  // Much the same picture, only softer.
  expect(near(low, (high[0] << 16) | (high[1] << 8) | high[2], 40), `high ${hex(high)}, low ${hex(low)}`).toBe(true);
});

/** A sandbox station with solar panels and a radiator on a truss, and a lab of racks, at this tick. */
async function equipped(page: Page, tick: number): Promise<void> {
  const run = (s: Station, ...commands: Command[]) =>
    commands.reduce((x, c) => {
      const r = applyCommand(x, c);
      if (!r.ok) throw new Error(r.message);
      return r.station;
    }, s);
  const station = run(
    createStation(),
    { type: "place", module: "truss", position: { x: 1, y: 0 }, rotation: 90 },
    { type: "fit", moduleId: 2, mount: { kind: "hardpoint", index: 0 }, equipment: "solar-panel" },
    { type: "fit", moduleId: 2, mount: { kind: "hardpoint", index: 1 }, equipment: "solar-panel" },
    { type: "fit", moduleId: 2, mount: { kind: "hardpoint", index: 3 }, equipment: "radiator" },
  );
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name: "station.json", mimeType: "application/json", buffer: Buffer.from(saveStation({ ...station, tick })) });
  await page.mouse.move(5, 450);
  await expect(view(page)).toHaveAttribute("data-earth", "ready", { timeout: 15_000 });
  await expect(view(page)).toHaveAttribute("data-earth-drawn", new RegExp(`^${tick}:`));
  await page.waitForTimeout(300);
}

test("equipment is hardware: solar cells, not the power colour, dark in Eclipse (#269)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  // The panel on the truss's south side stands in the cell below it: a spot on its cells, clear of the lines between them.
  const panel = () => pixelAt(page, 3, 1, -10, -3);
  await equipped(page, 100);
  const day = await panel();
  expect(near(day, hardware.solarCell, 30), `panel by day ${hex(day)}`).toBe(true);
  expect(near(day, network.power, 60), `panel by day ${hex(day)}`).toBe(false);
  await equipped(page, 1000);
  const night = await panel();
  expect(brightness(night), `day ${hex(day)}, Eclipse ${hex(night)}`).toBeLessThan(brightness(day) * 0.6);
  // The schematic keeps the network colour.
  await (await menu(page)).locator("#look").selectOption("schematic");
  await page.mouse.move(5, 450);
  await expect.poll(async () => near(await panel(), network.power, 30)).toBe(true);
});

/** Closes the chapter's briefing, which opens over the station, however slow the machine: left open it hides what a test looks at. */
async function closeBriefing(page: Page): Promise<void> {
  const begin = page.getByRole("button", { name: "Begin" });
  await begin.click({ timeout: 20_000 });
  await expect(begin).toBeHidden();
}

/** A campaign with a scientist and engineers aboard, one of them fitting a rack, and visitors in their capsule (#270). */
function crewed(): Station {
  const start = createCampaign(1);
  const modules = start.modules.map((m) =>
    m.type === "habitat" ? { ...m, crew: 4, scientists: 2 } : m.type === "crew-vehicle" ? { ...m, crew: 0, visitors: 3 } : m,
  );
  const campaign = { ...start.campaign!, roles: { scientists: 2, chosen: true }, cargo: { ...start.campaign!.cargo, equipment: { "data-storage": 1, antenna: 1 } } };
  const habitat = modules.find((m) => m.type === "habitat")!.id;
  const commands: Command[] = [
    { type: "queue-install", moduleId: habitat, mount: { kind: "slot", index: 2 }, equipment: "data-storage" },
    { type: "queue-install", moduleId: habitat, mount: { kind: "hardpoint", index: 0 }, equipment: "antenna" },
  ];
  return commands.reduce((s: Station, c) => {
    const r = applyCommand(s, c);
    if (!r.ok) throw new Error(r.message);
    return r.station;
  }, { ...start, modules, campaign });
}

test("crew are figures in their modules, at their jobs and outside, and the schematic has none (#270)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const station = crewed();
  const figures = crewScene(station).figures;
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name: "station.json", mimeType: "application/json", buffer: Buffer.from(saveStation(station)) });
  await closeBriefing(page);
  await page.mouse.move(5, 450);
  await expect(view(page)).toHaveAttribute("data-earth", "ready", { timeout: 15_000 });
  await page.waitForTimeout(300);

  // Each figure's shoulders, just off its head to its left, clear of the patch on its right.
  const clothes = (f: CrewFigure) => pixelAt(page, 0, 0, f.x - CELL / 2 + Math.sin(f.facing) * 4, f.y - CELL / 2 - Math.cos(f.facing) * 4);
  const worn = { crew: hardware.crewClothes, civilian: hardware.civilian, suit: hardware.spacesuit };
  const seen = { crew: 0, civilian: 0, suit: 0 };
  for (const f of figures) {
    const kind = f.outside ? "suit" : f.wears === "civilian" ? "civilian" : "crew";
    const pixel = await clothes(f);
    expect(near(pixel, worn[kind], 40), `${kind} at ${f.x},${f.y}: ${hex(pixel)}`).toBe(true);
    seen[kind]++;
  }
  expect(seen).toEqual({ crew: 2, civilian: 3, suit: 2 });

  // The schematic draws no figures in its modules.
  await (await menu(page)).locator("#look").selectOption("schematic");
  await page.mouse.move(5, 450);
  const inside = figures.find((f) => !f.outside)!;
  await expect.poll(async () => near(await clothes(inside), hardware.crewClothes, 40)).toBe(false);
});

/** Points of light in the strip of sky above the limb: pixels clearly brighter than the sky round them. */
async function starPoints(page: Page): Promise<number> {
  const clip = { x: 290, y: 0, width: 640, height: 50 };
  await page.waitForTimeout(500);
  const shot = PNG.sync.read(await page.screenshot({ clip }));
  const lum = (x: number, y: number) => {
    const i = (y * shot.width + x) * 4;
    return shot.data[i]! + shot.data[i + 1]! + shot.data[i + 2]!;
  };
  let points = 0;
  for (let y = 3; y < shot.height - 3; y++) {
    for (let x = 3; x < shot.width - 3; x++) {
      const around = (lum(x - 3, y) + lum(x + 3, y) + lum(x, y - 3) + lum(x, y + 3)) / 4;
      if (lum(x, y) > around + 30) points++;
    }
  }
  return points;
}

test("no stars by day; the real stars at night, above the limb (#290)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await at(page, 100);
  expect(await starPoints(page), "points of light by day").toBe(0);
  await at(page, 1000);
  expect(await starPoints(page), "points of light at night").toBeGreaterThan(3);
});

/**
 * A chapter 2 campaign that ordered a Light cargo for the window at tick 2400,
 * seen at tick 4972, when Wallops is in view to the left of the station. With
 * this seed the launch is scrubbed for weather; on Easy nothing is scrubbed.
 */
function stormSave(difficulty: "standard" | "easy"): string {
  const start = createCampaign(22);
  const station: Station = { ...start, difficulty, campaign: { ...start.campaign!, chapter: 2, money: 500 } };
  const ordered = applyCommand(station, { type: "order-launch", vehicle: "light-cargo", window: 2400, manifest: { equipment: {}, food: 30, water: 0 } });
  if (!ordered.ok) throw new Error(ordered.message);
  return saveStation(advance(ordered.station, 4972 - ordered.station.tick));
}

/**
 * The backdrop round Wallops, as raw pixels, clear of the panels (which blur what's behind them).
 * `briefing`: the chapter's briefing opens, as it does the first time only.
 */
async function overWallops(page: Page, file: string, storms: number, briefing = false): Promise<Buffer> {
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name: "station.json", mimeType: "application/json", buffer: Buffer.from(file) });
  if (briefing) await closeBriefing(page);
  await page.mouse.move(5, 300);
  await expect(view(page)).toHaveAttribute("data-earth", "ready", { timeout: 15_000 });
  // Drawn for this save's moment, with its storm or none...
  await expect(view(page)).toHaveAttribute("data-earth-drawn", `4972:${storms}`, { timeout: 15_000 });
  // ...with the grid if the cargo ship is here, waiting to dock (a storm holds it on the ground)...
  await expect(view(page)).toHaveAttribute("data-grid", String(storms === 0));
  // ...and on screen: wait until the picture stops changing.
  const shot = async () => PNG.sync.read(await page.screenshot({ clip: { x: 290, y: 350, width: 80, height: 100 } })).data;
  let last = await shot();
  for (let tries = 0; tries < 20; tries++) {
    await page.waitForTimeout(250);
    const now = await shot();
    if (Buffer.compare(now, last) === 0) return now;
    last = now;
  }
  throw new Error("the backdrop never stopped changing");
}

test("a launch scrubbed for weather has a storm over its site, and a clear launch none (#286)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const clear = await overWallops(page, stormSave("easy"), 0, true);
  const stormy = await overWallops(page, stormSave("standard"), 1);
  const changed = (a: Buffer, b: Buffer) => {
    let n = 0;
    for (let i = 0; i < a.length; i += 4) {
      const d = Math.abs(a[i]! - b[i]!) + Math.abs(a[i + 1]! - b[i + 1]!) + Math.abs(a[i + 2]! - b[i + 2]!);
      if (d > 24) n++;
    }
    return n;
  };
  // The storm covers much of the patch round the site; the same clear launch
  // again shows none of it. (Not byte for byte: the graphics may round a few
  // pixels differently from one drawing to the next.)
  expect(changed(clear, stormy), "pixels changed by the storm").toBeGreaterThan(clear.length / 4 / 5);
  const again = await overWallops(page, stormSave("easy"), 0);
  expect(changed(clear, again), "pixels changed when the same clear moment is drawn again").toBeLessThan(clear.length / 4 / 100);
});
