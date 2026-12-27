// The Look (#267, #268): Earth behind the station and modules drawn as hardware
// in the Illustrated look, the grid only while building, an overlay crossfading
// to the schematic, the Look and Always show names settings, and a storm over a
// launch site held for weather (#286), the stars only at night (#290), and
// equipment as hardware (#269), crew as figures (#270), spacecraft (#271), the
// approaches docking ports need clear (#298), damage (#272),
// detail by zoom (#273), and what's off the screen left out (#307).
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";
import { advance, applyCommand, checkPlacement, createCampaign, createStation, DOCKING_TICKS, dockingSpots, MODULE_TYPES, saveStation, withFire, withLeak, type Command, type Station } from "../src/sim";
import { crewScene, type CrewFigure } from "../src/view/crewLook";
import { damageLook } from "../src/view/damageLook";
import { bounds, CELL } from "../src/view/geometry";
import { hardware, network, palette, patchColours } from "../src/view/palette";
import { chooseSettings, clickCell, expect, importSave, newGame, openGroup, pressed, test } from "./helpers";
import { hex, near, pixelAt, screenPoint, type Rgb } from "./pixels";

test.use({ look: "illustrated" });

const view = (page: Page) => page.locator("#view");

/** Opens a sandbox station at this tick, paused. */
async function at(page: Page, tick: number): Promise<void> {
  await page.locator('[data-speed="0"]').click();
  const file = saveStation({ ...createStation(), tick });
  await importSave(page, file);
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

  // In Eclipse the backdrop and the hull darken, and the rooms keep their own light (#270, #329).
  await at(page, 1000);
  const night = await empty(page);
  expect(brightness(night), `day ${hex(day)}, Eclipse ${hex(night)}`).toBeLessThan(brightness(day));
  const hull = brightness(await station(page)) / brightness(core);
  expect(hull).toBeLessThan(0.75);
  expect(brightness(await deck(page)) / brightness(room), "the room against the hull").toBeGreaterThan(hull * 1.2);

  // The station is hardware: the core node's hull is thermal blanket.
  expect(near(core, hardware.blanket, 30), `core node hull ${hex(core)}`).toBe(true);

  // Schematic: the plain background, and the station as a blueprint.
  await chooseSettings(page, { Look: "Schematic" });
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

  // Asking for reduced motion makes the change instant, on the device or in Settings (#361).
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.keyboard.press("h");
  await expect(view(page)).toHaveAttribute("data-crossfade", "0");
  expect(near(await station(page), hardware.blanket, 30)).toBe(false);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.keyboard.press("h");
  await expect(view(page)).toHaveAttribute("data-crossfade", "150");
  await chooseSettings(page, { Motion: "Reduced" });
  await page.keyboard.press("h");
  await expect(view(page)).toHaveAttribute("data-crossfade", "0");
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

test("a module's name shows when it's pointed at or selected, by mouse, keyboard or touch, or always (#330)", async ({ page, browser }) => {
  await at(page, 100);
  // Nothing pointed at, no name.
  await expect(view(page)).toHaveAttribute("data-names", "");
  const spot = await screenPoint(page, 0, 0);
  await page.mouse.move(spot.x, spot.y);
  await expect(view(page)).toHaveAttribute("data-names", "1");
  await page.mouse.move(5, 450);
  await expect(view(page)).toHaveAttribute("data-names", "");
  // From the keyboard, and Esc lets go.
  await page.keyboard.press("]");
  await expect(view(page)).toHaveAttribute("data-names", "1");
  await page.keyboard.press("Escape");
  await expect(view(page)).toHaveAttribute("data-names", "");
  // Always.
  await chooseSettings(page, { "Always show names": "On" });
  await expect(view(page)).toHaveAttribute("data-names", "1");

  // By touch: a tap selects.
  const phone = await browser.newContext({ hasTouch: true });
  const tapped = await phone.newPage();
  await tapped.addInitScript(() => localStorage.setItem("orbitwright.tour", "done"));
  await tapped.goto(page.url());
  await newGame(tapped, "Sandbox");
  await expect(view(tapped)).toHaveAttribute("data-names", "");
  const finger = await screenPoint(tapped, 0, 0);
  await tapped.touchscreen.tap(finger.x, finger.y);
  await expect(view(tapped)).toHaveAttribute("data-names", "1");
  await phone.close();
});

test("at low Earth detail, Earth is still drawn behind the station (#288)", async ({ page }) => {
  await at(page, 100);
  const high = await empty(page);
  await chooseSettings(page, { "Earth detail": "Low" });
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
  await importSave(page, { ...station, tick });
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
  await chooseSettings(page, { Look: "Schematic" });
  await page.mouse.move(5, 450);
  await expect.poll(async () => near(await panel(), network.power, 30)).toBe(true);
});

/** Closes the chapter's briefing, which opens over the station, however slow the machine: left open it hides what a test looks at. */
async function closeBriefing(page: Page): Promise<void> {
  const begin = page.getByRole("button", { name: "Begin" });
  await begin.click({ timeout: 20_000 });
  await expect(begin).toBeHidden();
}

/** A campaign with a scientist and engineers aboard, one of them fitting a rack, and visitors in the docking hub (#270). */
function crewed(): Station {
  const start = createCampaign(1);
  const modules = start.modules.map((m) =>
    m.type === "habitat" ? { ...m, crew: 4, scientists: 2 } : m.type === "docking-hub" ? { ...m, visitors: 2 } : m,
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
  await importSave(page, station);
  await closeBriefing(page);
  await page.mouse.move(5, 450);
  await expect(view(page)).toHaveAttribute("data-earth", "ready", { timeout: 15_000 });
  await page.waitForTimeout(300);

  // Round the middle of each figure, whichever side of them is seen and wherever their arms are (#395): they may have drifted a little (#337).
  const wearing = async (f: CrewFigure, colour: number) => {
    const at = await screenPoint(page, 0, 0, f.x - CELL / 2, f.y - CELL / 2);
    const { data } = PNG.sync.read(await page.screenshot({ clip: { x: Math.round(at.x) - 9, y: Math.round(at.y) - 9, width: 18, height: 18 } }));
    return Array.from({ length: data.length / 4 }, (_, i): Rgb => [data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!]).filter((p) => near(p, colour, 40)).length >= 2;
  };
  const worn = { crew: hardware.crewClothes, civilian: hardware.civilian, suit: hardware.spacesuit };
  const seen = { crew: 0, civilian: 0, suit: 0 };
  for (const f of figures) {
    const kind = f.outside ? "suit" : f.wears === "civilian" ? "civilian" : "crew";
    expect(await wearing(f, worn[kind]), `${kind} at ${f.x},${f.y}`).toBe(true);
    seen[kind]++;
  }
  expect(seen).toEqual({ crew: 2, civilian: 2, suit: 2 });

  // The schematic draws no figures in its modules.
  await chooseSettings(page, { Look: "Schematic" });
  await page.mouse.move(5, 450);
  // All but whoever was where the habitat's letters are.
  const clear = figures.filter((f) => !f.outside && f.wears !== "engineer");
  expect(clear).toHaveLength(3);
  for (const f of clear) await expect.poll(async () => wearing(f, f.wears === "civilian" ? worn.civilian : worn.crew)).toBe(false);
});

test("someone called to another room travels there, and everyone holds still while paused (#386)", async ({ page }) => {
  await page.locator('[data-speed="0"]').click();
  const station = createCampaign(1);
  const [hub, habitat] = (["docking-hub", "habitat"] as const).map((type) => station.modules.find((m) => m.type === type)!.id) as [number, number];
  await importSave(page, station);
  await closeBriefing(page);
  const [inside, travelling] = [() => view(page).getAttribute("data-crew").then((v) => JSON.parse(v ?? "{}") as Record<string, number>), () => view(page).getAttribute("data-travelling")];
  await expect.poll(inside).toEqual({ [habitat]: 2 });
  await clickCell(page, 0, 0);
  await openGroup(page.locator("#inspector"), "Crew and air");
  await page.getByRole("button", { name: "One more crew" }).click();
  await expect(page.locator(".crew-control")).toContainText("1 / 2");
  // Nobody sets off until the clock runs: they're counted in the hub, and still drawn in the habitat.
  await expect.poll(travelling).not.toBe("0");
  expect(await inside()).toEqual({ [habitat]: 2 });
  const running = async (speed: number) => {
    await page.locator(`[data-speed="${speed}"]`).click();
    await pressed(page, speed);
  };
  await running(1);
  await expect.poll(inside, { timeout: 60_000 }).toEqual({ [hub]: 1, [habitat]: 1 });
  await running(0);
  const still = await view(page).getAttribute("data-crew");
  const picture = () => page.locator("#view canvas").screenshot();
  await page.waitForTimeout(300);
  const before = await picture();
  await page.waitForTimeout(600);
  expect((await picture()).equals(before)).toBe(true);
  expect(await view(page).getAttribute("data-crew")).toBe(still);
});

test("a spacewalking pair come out of the airlock and work at the part, then go back in (#387)", async ({ page }) => {
  await page.locator('[data-speed="0"]').click();
  const start = createCampaign(1);
  const habitat = start.modules.find((m) => m.type === "habitat")!.id;
  const stocked: Station = { ...start, campaign: { ...start.campaign!, cargo: { ...start.campaign!.cargo, equipment: { antenna: 1 } } } };
  const queued = applyCommand(stocked, { type: "queue-install", moduleId: habitat, mount: { kind: "hardpoint", index: 0 }, equipment: "antenna" });
  if (!queued.ok) throw new Error(queued.message);
  await importSave(page, queued.station);
  await closeBriefing(page);
  const outside = () => view(page).getAttribute("data-outside");
  await expect.poll(outside).toBe("2");
  // In their suits at the part: white, where the scene has them.
  await page.mouse.move(5, 450);
  await expect(view(page)).toHaveAttribute("data-earth", "ready", { timeout: 20_000 });
  const [one] = crewScene(queued.station).figures.filter((f) => f.outside);
  const near4 = () => Promise.all([-3, 0, 3].flatMap((dx) => [-3, 0, 3].map((dy) => pixelAt(page, 0, 0, one!.x - CELL / 2 + dx, one!.y - CELL / 2 + dy))));
  await expect.poll(async () => (await near4()).some((p) => near(p, hardware.spacesuit, 40))).toBe(true);
  // The job ends: they climb back, and go in without their suits.
  await page.locator('[data-speed="10"]').click();
  await expect.poll(outside, { timeout: 80_000 }).toBe("0");
  await expect.poll(async () => JSON.parse((await view(page).getAttribute("data-crew")) ?? "{}") as Record<string, number>, { timeout: 30_000 }).toEqual({ [habitat]: 2 });
});

test("Visitors come out to look round, and go back aboard when the module they're in catches fire (#388, #390)", async ({ page }) => {
  await page.locator('[data-speed="0"]').click();
  const start = createCampaign(1);
  const c = start.campaign!;
  // A sponsor's two Visitors, just docked at the hub, with most of their stay to come.
  const contract = { ...c.board[0]!.contract, title: "Two Visitors", holds: [], orbits: 50, host: { kind: "visitors" as const, stay: 20, visitors: 2 } };
  const taken = applyCommand({ ...start, campaign: { ...c, board: [{ offerId: 9, contract }] } }, { type: "accept-contract", offerId: 9 });
  if (!taken.ok) throw new Error(taken.message);
  const [run] = taken.station.campaign!.contracts;
  const here = { ...run!, host: { ...run!.host!, arrived: true as const } };
  const waiting: Station = { ...taken.station, campaign: { ...taken.station.campaign!, contracts: [here], arrivals: [{ id: 1, module: "crew-vehicle", visitors: 2, hostFor: run!.id }] } };
  const spot = dockingSpots(waiting, 1)[0]!;
  const docking = applyCommand(waiting, { type: "dock", arrivalId: 1, position: spot.position, rotation: spot.rotation });
  if (!docking.ok) throw new Error(docking.message);
  const docked = advance(docking.station, DOCKING_TICKS + 1);
  const hub = docked.modules.find((m) => m.type === "docking-hub")!.id;
  const out = crewScene(docked).figures.filter((f) => f.wears === "civilian").length;
  expect(out).toBeGreaterThan(0);
  await importSave(page, docked);
  await closeBriefing(page);
  await expect(view(page)).toHaveAttribute("data-visiting", String(out));
  // They count aboard their own spacecraft, not where they're looking round.
  expect(JSON.parse((await view(page).getAttribute("data-crew"))!)).not.toHaveProperty(String(hub));
  await importSave(page, withFire(docked, hub));
  await expect(view(page)).toHaveAttribute("data-visiting", "0");
});

test("spacecraft are closed hulls that fly in to dock and off again, and the station's own carry the mission's patch (#271)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const start = createCampaign(1);
  const mission = { ...start.mission, shape: "round" as const, symbol: "star" as const, ground: "maroon" as const, symbolColour: "white" as const, trim: "sky" as const };
  /** A cargo ship at the hub's east port, docked or part way in. */
  const withShip = (docking: number | null): Station => ({
    ...start,
    mission,
    tick: 100,
    nextModuleId: 11,
    modules: [
      ...start.modules,
      { ...start.modules.find((m) => m.type === "crew-vehicle")!, id: 10, type: "cargo-ship", crew: 0, position: { x: 1, y: 0 }, rotation: 180, ...(docking === null ? {} : { attachment: { stage: "docking" as const, until: 100 + docking } }) },
    ],
    campaign: { ...start.campaign!, deliveries: [{ moduleId: 10, cargo: { food: 0, water: 0, equipment: {} }, ...(docking === null ? { leavesAt: 101 } : {}) }] },
  });
  const open = async (station: Station, briefing = false) => {
    await page.locator('[data-speed="0"]').click();
    await importSave(page, station);
    // The chapter's briefing opens only the first time.
    if (briefing) await closeBriefing(page);
    await expect(page.locator('[data-speed="0"]')).toHaveAttribute("aria-pressed", "true");
    await page.mouse.move(5, 450);
    await expect(view(page)).toHaveAttribute("data-earth", "ready", { timeout: 15_000 });
  };
  // On the ship's hull, off its name, in the second cell out from its port; and on the spacecraft's patch, off its symbol.
  const hull = () => pixelAt(page, 2, 0, -10, 8);
  const patch = () => pixelAt(page, -1, 0, -19, 6);

  await open(withShip(null), true);
  await expect.poll(async () => near(await hull(), hardware.blanket, 40)).toBe(true);
  expect(near(await patch(), patchColours.maroon, 40), `patch ${hex(await patch())}`).toBe(true);

  // Unloaded, it leaves as the clock runs, and its port is free.
  await page.locator('[data-speed="1"]').click();
  await expect.poll(async () => near(await hull(), hardware.blanket, 40), { timeout: 20_000 }).toBe(false);

  // Half way through docking it's still on its way in, and nearly docked it's nearly there.
  await open(withShip(150));
  const far = await hull();
  expect(near(far, hardware.blanket, 40), `berth while it's far off ${hex(far)}`).toBe(false);
  await open(withShip(1));
  await expect.poll(async () => near(await hull(), hardware.blanket, 40)).toBe(true);

  // The schematic has neither patch nor hull.
  await chooseSettings(page, { Look: "Schematic" });
  await page.mouse.move(5, 450);
  await expect.poll(async () => near(await patch(), patchColours.maroon, 40)).toBe(false);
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

test("damage is drawn over the illustration, with the status rings still showing, and an overlay has none of it (#272)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const start = createCampaign(1);
  const habitat = start.modules.find((m) => m.type === "habitat")!;
  const room = bounds(habitat);
  const at = (x: number, y: number) => pixelAt(page, 0, 0, x - CELL / 2, y - CELL / 2);
  const deck = () => at(room.left + 35, room.top + 20);
  const show = async (station: Station) => {
    await importSave(page, station);
    await page.mouse.move(5, 450);
  };
  await page.locator('[data-speed="0"]').click();
  const holed = withLeak(start, habitat.id, "large", "west");
  const [vent] = damageLook(holed).vents;
  const jet = () => at(vent!.x - 8, vent!.y);
  // How much redder than any other colour the ring's place is. A red ring pulses down to about a third of its
  // strength, so its full colour is there less than half the time, but it's plainly red all through.
  // Clear of the bracket of the hardpoint in the middle of this side.
  const ringRed = async () => {
    const [red, green, blue] = await at(room.left - 3, room.top + 95);
    return red - Math.max(green, blue);
  };

  await show(start);
  await closeBriefing(page);
  await page.mouse.move(5, 450);
  await expect(view(page)).toHaveAttribute("data-earth", "ready", { timeout: 15_000 });
  await page.waitForTimeout(300);
  const clean = await deck();
  const space = await jet();
  expect(await ringRed(), "no ring yet").toBeLessThan(10);

  // Mist from the hole, out into space.
  await show(holed);
  await expect.poll(async () => brightness(await jet()), "mist").toBeGreaterThan(brightness(space) + 60);

  // A large fire: its flames, its smoke over the deck, and the red ring round the module.
  const burning = withFire(start, habitat.id);
  await show({ ...burning, fires: [{ ...burning.fires[0]!, size: "large" }], air: { ...burning.air, [habitat.id]: { o2: 20, co2: 0.1, smoke: 0.12 } } });
  await expect.poll(async () => near(await at(room.left + 19, room.top + room.height - 12), palette.warning, 40), "flame").toBe(true);
  // Smoke greys the floor's own colour (#329).
  const smoky = await deck();
  expect(Math.hypot(...smoky.map((v, i) => v - clean[i]!)), `smoke over the deck: ${hex(clean)} to ${hex(smoky)}`).toBeGreaterThan(20);
  await expect.poll(ringRed, "red ring").toBeGreaterThan(30);

  // Burnt out: charred.
  await show({ ...start, burntOut: [habitat.id], offline: [habitat.id] });
  await expect.poll(async () => brightness(await deck()), "burnt out").toBeLessThan(brightness(clean) * 0.5);

  // An overlay is the plain schematic: no mist.
  await show(holed);
  await expect.poll(async () => brightness(await jet()), "mist").toBeGreaterThan(brightness(space) + 60);
  await page.keyboard.press("p");
  await expect.poll(async () => near(await jet(), palette.background, 20)).toBe(true);
});

test("zooming out closes the modules' roofs, and zooming back draws nothing again (#273)", async ({ page }) => {
  await at(page, 100);
  const detail = () => view(page).getAttribute("data-detail");
  const draws = async () => Number(await view(page).getAttribute("data-draws"));
  await expect.poll(detail).toBe("near");
  expect(near(await deck(page), hardware.blanket, 40), "open to view").toBe(false);
  for (const level of ["middle", "middle", "middle", "far"]) {
    await page.keyboard.press("-");
    await expect.poll(detail).toBe(level);
  }
  // The core node's roof, where its deck was.
  await expect.poll(async () => near(await deck(page), hardware.blanket, 40), "roof").toBe(true);
  const before = await draws();
  for (let i = 0; i < 4; i++) await page.keyboard.press("=");
  await expect.poll(detail).toBe("near");
  await expect.poll(async () => near(await deck(page), hardware.blanket, 40), "open again").toBe(false);
  for (let i = 0; i < 4; i++) await page.keyboard.press("-");
  await expect.poll(detail).toBe("far");
  expect(await draws(), "each level's drawing was kept").toBe(before);
  // An overlay is the schematic at any zoom.
  await page.keyboard.press("p");
  await expect.poll(detail).toBe("");
});

test("what's off the screen isn't drawn, and is again once panned back to (#307)", async ({ page }) => {
  await at(page, 100);
  await expect(view(page)).toHaveAttribute("data-away", "0");
  const spots = async () => [await station(page), await deck(page)];
  const before = await spots();
  const drag = async (from: number, to: number) => {
    await page.mouse.move(400, from);
    await page.mouse.down();
    await page.mouse.move(400, to, { steps: 4 });
    await page.mouse.up();
  };
  await drag(100, 750);
  await expect.poll(async () => Number(await view(page).getAttribute("data-away"))).toBeGreaterThan(0);
  await drag(750, 100);
  await expect(view(page)).toHaveAttribute("data-away", "0");
  await page.mouse.move(5, 450);
  const after = await spots();
  after.forEach((rgb, i) => expect(Math.max(...rgb.map((c, k) => Math.abs(c - before[i]![k]!))), `before ${hex(before[i]!)}, after ${hex(rgb)}`).toBeLessThanOrEqual(3));
});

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
  await importSave(page, file);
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

test("ports are plain hatches until there's something to build or dock, and always marked in the schematic (#334)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.locator('[data-speed="0"]').click();
  await importSave(page, createStation());
  await page.mouse.move(5, 450);
  // The core node's north port, just out from its hull.
  const port = () => pixelAt(page, 0, 0, 0, -21);
  const marked = async (on: boolean) => {
    await expect(view(page)).toHaveAttribute("data-marks", String(on));
    await expect.poll(async () => near(await port(), palette.portFree, 40)).toBe(on);
  };
  await marked(false);
  await page.locator('#modules [data-id="lab"]').click();
  await page.mouse.move(5, 450);
  await marked(true);
  await page.keyboard.press("Escape");
  await marked(false);
  await chooseSettings(page, { Look: "Schematic" });
  await page.mouse.move(5, 450);
  await marked(true);
  await chooseSettings(page, { Look: "Illustrated" });

  // Choosing where a spacecraft docks marks them too, until it's put off.
  const start = createCampaign(1);
  await importSave(page, { ...start, campaign: { ...start.campaign!, arrivals: [{ id: 1, module: "cargo-ship" as const, cargo: { food: 10, water: 0, equipment: {} } }], nextArrivalId: 2 } });
  await closeBriefing(page);
  await expect(page.getByRole("dialog", { name: "Dock the cargo ship" })).toBeVisible();
  await expect(view(page)).toHaveAttribute("data-marks", "true");
  await page.getByRole("dialog", { name: "Dock the cargo ship" }).getByRole("button", { name: "Later" }).click();
  await expect(view(page)).toHaveAttribute("data-marks", "false");
});

test("docking ports' approaches show while building and while choosing a port, an obstructed cell in red with why (#298)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const place = (s: Station, command: Omit<Extract<Command, { type: "place" }>, "type">): Station => {
    const r = applyCommand(s, { type: "place", ...command });
    if (!r.ok) throw new Error(r.message);
    return r.station;
  };
  // A docking node below the core node, its docking ports facing east and west along row 1; and core nodes in a row above the east one.
  let station = place(createStation(), { module: "docking-node", position: { x: 0, y: 1 }, rotation: 0 });
  for (const x of [1, 2, 3]) station = place(station, { module: "core-node", position: { x, y: 0 }, rotation: 0 });
  // Somewhere a lab joins the station and lies across the approach.
  const at = [-3, -2, -1, 0, 1, 2, 3, 4].flatMap((x) => [1, 2].map((y) => ({ x, y }))).find((position) => {
    const r = checkPlacement(station, { type: "lab", position, rotation: 0 });
    return !r.ok && r.reason === "blocks-docking-port";
  });
  if (!at) throw new Error("no lab lies across the approach");
  await page.locator('[data-speed="0"]').click();
  await importSave(page, station);
  await page.mouse.move(5, 450);
  await expect(view(page)).toHaveAttribute("data-approach", "0:0");

  for (const look of ["illustrated", "schematic"] as const) {
    if (look === "schematic") await chooseSettings(page, { Look: "Schematic" });
    await expect(view(page)).toHaveAttribute("data-look", look);
    await page.locator('#modules [data-id="lab"]').click();
    await expect(view(page)).toHaveAttribute("data-approach", "6:0");
    // The west one, which nothing is near: on its chevron, drawn over the background.
    await expect.poll(async () => near(await pixelAt(page, -2, 1, 3, 0), palette.dockingPort, 90)).toBe(true);
    const over = await screenPoint(page, at.x + Math.floor((MODULE_TYPES.lab.width - 1) / 2), at.y + Math.floor((MODULE_TYPES.lab.height - 1) / 2));
    await page.mouse.move(over.x, over.y);
    await expect(view(page)).toHaveAttribute("data-approach", /^6:[1-3]$/);
    await expect(page.locator("#message, #hint").filter({ hasText: "approach to the docking node's east docking port" }).first()).toBeVisible();
    await page.keyboard.press("Escape");
    await page.mouse.move(5, 450);
    await expect(view(page)).toHaveAttribute("data-approach", "0:0");
  }

  // Choosing a port for a cargo ship: the docking hub's two show.
  const start = createCampaign(1);
  const waiting = { ...start, campaign: { ...start.campaign!, arrivals: [{ id: 1, module: "cargo-ship" as const, cargo: { food: 10, water: 0, equipment: {} } }], nextArrivalId: 2 } };
  await importSave(page, waiting);
  await closeBriefing(page);
  await expect(page.getByRole("dialog", { name: "Dock the cargo ship" })).toBeVisible();
  await expect(view(page)).toHaveAttribute("data-approach", "6:0");
});

test("the build menu shows each part's picture, name and what it does, with nothing cut off in a small window (#340)", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 600 });
  const parts = page.locator("#modules .part, #equipment .part");
  await expect(parts.first().locator("img")).toBeAttached();
  const found = await parts.evaluateAll((buttons) =>
    buttons.map((b) => {
      const picture = b.querySelector("img")!;
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [picture.naturalWidth, picture.naturalHeight];
      const c = canvas.getContext("2d")!;
      c.drawImage(picture, 0, 0);
      const pixels = c.getImageData(0, 0, canvas.width, canvas.height).data;
      const box = b.getBoundingClientRect();
      const colours = new Set<number>();
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 3]! > 200) colours.add((pixels[i]! << 16) | (pixels[i + 1]! << 8) | pixels[i + 2]!);
      return {
        id: (b as HTMLElement).dataset.id,
        colours: colours.size,
        does: b.querySelector(".part-does")!.textContent!.length,
        cut: b.scrollWidth > b.clientWidth || [...b.querySelectorAll("*")].some((e) => e.getBoundingClientRect().right > box.right || e.getBoundingClientRect().bottom > box.bottom + 1),
      };
    }),
  );
  expect(found.length).toBeGreaterThan(25);
  for (const part of found) {
    expect(part.colours, `${part.id}'s picture`).toBeGreaterThan(5);
    expect(part.does, `what ${part.id} does`).toBeGreaterThan(10);
    expect(part.cut, `${part.id} cut off`).toBe(false);
  }
  // By keyboard, and named in full for a screen reader.
  const lab = page.getByRole("button", { name: /^Lab Slots for lab racks/ });
  await lab.focus();
  await page.keyboard.press("Enter");
  await expect(lab).toHaveAttribute("aria-pressed", "true");
  await expect(lab).toBeInViewport();
});
