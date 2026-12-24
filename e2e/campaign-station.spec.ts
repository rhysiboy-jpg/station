// Campaign station running: launches, cargo, jobs, development, the systems strip and readouts.
import { readFileSync } from "node:fs";
import {
  advance,
  applyCommand,
  CHAPTERS,
  createCampaign,
  TICKS_PER_ORBIT,
  hardpointsOf,
  loadStation,
  mountKey,
  saveStation,
  withFire,
  withLeak,
  type Station,
} from "../src/sim";
import { stepChapters } from "../src/sim/chapters";
import { newModule } from "../src/sim/station";
import { statusLines } from "../src/ui/statusLines";
import { clickCell, closeBriefing, expect, load, pointAt, test, win } from "./helpers";
import { pixelAt } from "./pixels";

test.use({ start: "start screen" });

test("in a campaign, the systems strip shows each system's state; a chip opens its detail and overlay", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  const strip = page.getByRole("group", { name: "Station systems" });
  for (const name of ["Power", "Heat", "Air", "Water", "Data", "Crew", "Food"]) await expect(strip.getByRole("button", { name: new RegExp(`^${name}`) })).toBeVisible();
  await expect(strip.locator('[data-system="crew"] .chip-value')).toHaveText("2 / 4");
  await expect(strip.locator('[data-system="air"] .chip-value')).toHaveClass(/good/);
  const detail = page.locator("#system-detail");
  await expect(detail).toBeHidden();

  // A network's chip shows its detail and its overlay; clicking again hides both.
  const heat = strip.locator('[data-system="heat"]');
  await heat.click();
  await expect(heat).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#heat-loop")).toBeVisible();
  await expect(page.locator("#power-flow")).toBeHidden();
  await page.keyboard.press("p");
  await expect(page.locator("#power-flow")).toBeVisible();
  await expect(heat).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("p");
  await expect(detail).toBeHidden();

  // Crew and food have no overlay: their chips show the detail only.
  await strip.locator('[data-system="crew"]').click();
  await expect(page.locator("#seats")).toBeVisible();
  await strip.locator('[data-system="food"]').click();
  await expect(page.locator("#food")).toBeVisible();
  await expect(page.locator("#seats")).toBeHidden();
  await strip.locator('[data-system="food"]').click();
  await expect(detail).toBeHidden();
});

test("in a campaign, orders a launch, cancels it, and queues a removal job", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator("[data-speed=\"0\"]").click();

  // Plan a launch with a lab rack and some food, and order it.
  const planner = (await win(page, "launches")).locator("#planner");
  await planner.getByRole("button", { name: "More: Lab rack" }).click();
  await planner.getByRole("button", { name: "More: Food" }).click();
  await expect(planner).toContainText("510 / 3000 kg");
  await expect(planner.locator("#planner-vehicle")).toHaveText("Light cargo vehicle: the cheapest that can carry it.");
  await planner.getByRole("button", { name: /^Order for/ }).click();
  // Ordered: the plan empties for the next one.
  await expect(planner.locator("#planner-blockers")).toHaveText("Put something on the launch first.");
  await expect(page.locator("#money")).toHaveText("$55.0M");
  await expect((await win(page, "launches"))).toContainText("lifts off orbit 3");

  // Cancel it for a full refund.
  await (await win(page, "launches")).getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator("#money")).toHaveText("$100.0M");

  // Take the battery out of the docking hub: a job for the crew.
  await clickCell(page, 0, 0);
  await page.locator("#inspector").getByRole("button", { name: "Remove" }).first().click();
  await expect((await win(page, "jobs"))).toContainText("Remove battery");
});

test("in a campaign, accepts a contract, and queues a spacewalk to fit an antenna from the hold", async ({ page }) => {
  // A campaign with an antenna waiting in the cargo hold, as if a launch had arrived.
  const base = createCampaign(7);
  const campaign = base.campaign as NonNullable<typeof base.campaign>;
  const stocked = { ...base, campaign: { ...campaign, cargo: { ...campaign.cargo, equipment: { antenna: 1 } } } };
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name: "stocked.json", mimeType: "application/json", buffer: Buffer.from(saveStation(stocked)) });
  await closeBriefing(page);
  
  // The starter contract is on the board: take it.
  await (await win(page, "contracts")).locator(".offer", { hasText: "Sleep study" }).getByRole("button", { name: "Accept" }).click();
  await expect((await win(page, "contracts")).locator(".running")).toContainText("Sleep study");

  // Install the antenna on the habitat's first hardpoint: a spacewalk for two crew.
  await (await win(page, "cargo")).getByRole("button", { name: "Install" }).click();
  const habitat = stocked.modules.find((m) => m.type === "habitat");
  const hardpoint = habitat && hardpointsOf(stocked, habitat).find((h) => !h.blocked && !h.taken);
  if (!hardpoint) throw new Error("no free hardpoint on the habitat");
  const step = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[hardpoint.side];
  await clickCell(page, hardpoint.x + (step[0] ?? 0), hardpoint.y + (step[1] ?? 0));
  await expect((await win(page, "jobs"))).toContainText("Install antenna");
  await expect(page.locator("#message")).toContainText("spacewalk");
});

test("the inspector counts both spacewalkers from one module: none left to tend racks (#225)", async ({ page }) => {
  const base = createCampaign(1);
  const c = base.campaign as NonNullable<Station["campaign"]>;
  const stocked = { ...base, campaign: { ...c, cargo: { ...c.cargo, equipment: { antenna: 1 } } } };
  const habitat = stocked.modules.find((m) => m.type === "habitat");
  const hardpoint = habitat && hardpointsOf(stocked, habitat).find((h) => !h.blocked && !h.taken && !h.equipment);
  if (!habitat || !hardpoint) throw new Error("no free hardpoint on the habitat");
  const queued = applyCommand(stocked, { type: "queue-install", moduleId: habitat.id, mount: { kind: "hardpoint", index: hardpoint.index }, equipment: "antenna" });
  if (!queued.ok) throw new Error(queued.message);
  await load(page, advance(queued.station, 20), "spacewalk.json");
  await page.locator('[data-speed="0"]').click();
  await clickCell(page, 0, 2);
  await expect(page.locator("#inspector h2")).toHaveText("Habitat");
  await expect(page.locator("#inspector")).toContainText("spacewalk: installing antenna");
  await expect(page.locator("#inspector")).not.toContainText("free to tend racks");
});

test("in a campaign, orders a crew launch, within the room the station has", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await expect(page.locator("#seats")).toHaveText("4 (crew cap 4)");

  const planner = (await win(page, "launches")).locator("#planner");
  // Crew first in the planner; the crew spacecraft is picked for them.
  await expect(planner.locator("h4").first()).toHaveText("Crew");
  await planner.getByRole("button", { name: "More: Crew" }).click();
  await planner.getByRole("button", { name: "More: Crew" }).click();
  await expect(planner.locator("#planner-vehicle")).toContainText(/^Crew vehicle: carries \d crew\.$/);
  await planner.getByRole("button", { name: /^Order for/ }).click();
  // Ordered: the plan empties for the next one.
  await expect(planner.locator("#planner-blockers")).toHaveText("Put something on the launch first.");
  await expect((await win(page, "launches"))).toContainText("Crew vehicle");
});

test("in a campaign, the launch plan stays while Contracts is open or the window is closed, until it's ordered or cleared (#125, #126)", async ({ page }) => {
  const base = createCampaign(3);
  const rich = { ...base, campaign: { ...(base.campaign as NonNullable<typeof base.campaign>), money: 300 } };
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name: "rich.json", mimeType: "application/json", buffer: Buffer.from(saveStation(rich)) });
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();

  const planner = (await win(page, "launches")).locator("#planner");
  const vehicle = planner.locator('select[data-field="vehicle"]');
  const module = planner.locator('select[data-field="module"]');
  // A module is chosen directly; the module carrier is picked for it.
  await module.selectOption("core-node");
  await expect(planner.locator("#planner-vehicle")).toHaveText(/^Module carrier: carries the /);
  // Vehicles that can't carry it are unavailable, saying why. (Playwright's toBeDisabled doesn't read an option's attribute.)
  await expect(vehicle.locator('option[value="light-cargo"]')).toHaveAttribute("disabled", "");
  await expect(vehicle.locator('option[value="light-cargo"]')).toHaveAttribute("title", /can't carry a module/);

  // Contracts swaps windows cleanly, and the plan is still there after it, and after closing the window.
  await win(page, "contracts");
  await expect(page.locator("#contracts")).toBeVisible();
  await expect(planner).toBeHidden();
  await page.locator("#window-close").click();
  await win(page, "launches");
  await expect(module).toHaveValue("core-node");
  await expect(planner.getByRole("button", { name: /^Order for/ })).toBeEnabled();

  // Clear empties it, saying why it can't go, beside the Order button.
  await planner.getByRole("button", { name: "Clear" }).click();
  await expect(module).toHaveValue("");
  await expect(planner.getByRole("button", { name: "Order" })).toBeDisabled();
  await expect(planner.locator("#planner-blockers")).toHaveText("Put something on the launch first.");

  // The stuck planner, as the spec names it: choose the module carrier and a module, close it,
  // reopen it, choose a module again and order.
  await vehicle.selectOption("module-carrier");
  await expect(vehicle).toHaveValue("module-carrier");
  await module.selectOption("core-node");
  await page.locator("#window-close").click();
  await win(page, "launches");
  await expect(vehicle).toHaveValue("module-carrier");
  await expect(module).toHaveValue("core-node");
  await module.selectOption("");
  await module.selectOption("core-node");
  await expect(module).toHaveValue("core-node");
  await expect(planner.locator("#planner-vehicle")).toHaveText("Module carrier: as chosen.");
  await planner.getByRole("button", { name: /^Order for/ }).click();
  await expect(await win(page, "launches")).toContainText("Module carrier");
  await expect(module).toHaveValue("");
});

test("in a campaign, develops the airlock module", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  const development = (await win(page, "development"));
  await expect(development).toContainText("Robotic arm");
  await development.locator(".contract", { hasText: "Airlock module" }).getByRole("button", { name: "Develop" }).click();
  await expect(page.locator("#money")).toHaveText("$85.0M");
  await expect(development).toContainText("ready at orbit 6");
});

test("in a campaign, accepts a contract, orders a launch, waits for it to arrive, and docks it", async ({ page }) => {
  test.setTimeout(120_000);
  // A campaign just before its first launch window, with money for a module carrier.
  const base = advance(createCampaign(3), 7150);
  const campaign = base.campaign as NonNullable<typeof base.campaign>;
  const ready = { ...base, campaign: { ...campaign, money: 300 } };
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name: "ready.json", mimeType: "application/json", buffer: Buffer.from(saveStation(ready)) });
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();

  // Take the starter contract, then order a corridor on a module carrier for the coming window.
  // (Its first accept button: Accept, or the first reward if it offers a choice.)
  await (await win(page, "contracts")).locator(".offer").first().locator("button[data-accept]").first().click();
  await expect((await win(page, "contracts")).locator(".running")).toHaveCount(1);
  const planner = (await win(page, "launches")).locator("#planner");
  await planner.locator('select[data-field="module"]').selectOption("corridor");
  await planner.getByRole("button", { name: /^Order for/ }).click();
  await expect((await win(page, "launches"))).toContainText("Module carrier");

  // Run at 10x until it arrives (2 orbits of transit), then dock it beside the life support module.
  await page.locator('[data-speed="10"]').click();
  // A notice says it has arrived, with a Dock button; the Launches button shows it's waiting.
  await expect(page.locator("#notices")).toContainText("Corridor arrived", { timeout: 60_000 });
  await page.locator('[data-speed="0"]').click();
  await expect(page.locator('#toolbar [data-window="launches"] .tool-badge')).toHaveClass(/alert/);
  await expect(page.locator("#ticker-text")).toContainText("arrived");
  await page.locator("#notices").getByRole("button", { name: "Dock…" }).click();
  await clickCell(page, 1, 7);
  await expect(page.locator("#message")).toContainText("is docking");
});

// Playtest fixes (2026-12-01): water in the hold, and the guide following the chapter.

test("in a campaign, water in the cargo hold counts: the Water chip says how much is aboard, and the detail shows the hold", async ({ page }) => {
  const base = createCampaign(7);
  const c = base.campaign as NonNullable<Station["campaign"]>;
  await load(page, { ...base, campaign: { ...c, cargo: { ...c.cargo, water: 120 } } }, "water.json");

  const chip = page.locator('[data-system="water"]');
  await expect(chip.locator(".chip-value")).toHaveText("135 kg");
  await chip.click();
  await expect(page.locator("#water-total")).toHaveText("15.0 / 15 kg");
  await expect(page.locator("#water-hold")).toHaveText("120.0 kg");
});

test("in a campaign, hovering a part reads it out: a module, a hatch, a docking port, a solar panel", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  const readout = page.locator("#readout");

  await pointAt(page, 0, 0);
  await expect(readout).toContainText("Docking hub");
  await expect(readout).toContainText("°C");
  await pointAt(page, 0, 0, 0, 21);
  await expect(readout).toContainText("Hatch");
  await expect(readout).toContainText("crew, air");
  await pointAt(page, 0, 0, 21, 0);
  await expect(readout).toContainText("Docking port · free");
  await pointAt(page, 1, -3);
  await expect(readout).toContainText("Solar panel");
  await pointAt(page, 8, 8);
  await expect(readout).toBeHidden();
});

test("in a campaign, the Power chip shows the batteries' charge as a bar under its number, and the detail labels the floors (#119)", async ({ page }) => {
  const base = createCampaign(7);
  await load(page, { ...base, batteries: { "1:0": 4 } }, "charged.json");
  await page.locator('[data-speed="0"]').click();
  await page.mouse.move(5, 450);
  const chip = page.locator('[data-system="power"]');
  const bar = chip.locator(".chip-bar");
  // Nothing is drawn through the number: no floor marks on the chip, the charge is a bar under it.
  // The batteries hold 80% when loaded; a few ticks may run before the pause takes, so anything in the 80s
  // (none do since closing the briefing keeps the pause, #224).
  await expect(chip.locator(".floor")).toHaveCount(0);
  await expect(bar).toBeVisible();
  await expect(bar).toHaveClass(/good/);
  await expect(bar.locator(".chip-bar-fill")).toHaveAttribute("style", /width: 8\d(\.\d)?%/);
  await expect(chip.locator(".chip-value")).toHaveClass(/good/);
  await expect(chip).toHaveAttribute("title", /Batteries at 8\d%: nothing shed/);

  // The power detail labels each floor with what goes off there.
  await chip.click();
  await expect(page.getByRole("list", { name: "Shedding floors" })).toHaveText([
    "Below 50%: science and comms off",
    "Below 30%: cooling off",
    "Below 15%: water off",
  ].join(""));

  // Low: yellow below the first floor (50%), red below the last (15%).
  const reload = async (station: Station, name: string) => {
    // The same campaign again: its briefing has been read, so none shows.
    await page.locator("#import-file").setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(saveStation(station)) });
    await page.locator('[data-speed="0"]').click();
  };
  await reload({ ...base, batteries: { "1:0": 1.5 } }, "low.json");
  await expect(chip.locator(".chip-value")).toHaveClass(/warn/);
  await expect(bar).toHaveClass(/warn/);
  await reload({ ...base, batteries: { "1:0": 0.3 } }, "flat.json");
  await expect(chip.locator(".chip-value")).toHaveClass(/bad/);
  await expect(bar).toHaveClass(/bad/);
});

test("clicking a hatch closes it, sealing off that side, and clicking again opens it (#154)", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  // Let the welcome message clear.
  await page.waitForTimeout(3100);
  // The hatch between the docking hub (0, 0) and the habitat below it: click just inside the habitat's top edge.
  await pointAt(page, 0, 1, 0, -20);
  await expect(page.locator("#message")).toHaveText(/Hatch: click to close it, sealing off the habitat's side/);
  await clickCell(page, 0, 1, 0, -20);
  await expect(page.locator("#message")).toHaveText(/Hatch closed/);
  await page.waitForTimeout(3100);
  await pointAt(page, 0, 1, 0, -21);
  await expect(page.locator("#message")).toHaveText(/Hatch, closed: click to open it/);
  await clickCell(page, 0, 1, 0, -21);
  await expect(page.locator("#message")).toHaveText(/Hatch opened/);
});

test("smoke turns the Air chip red and names itself; a closed docking-port hatch reads as closed (#225)", async ({ page }) => {
  const base = advance(createCampaign(1), 1);
  const hab = base.modules.find((m) => m.type === "habitat");
  const air = hab && base.air[hab.id];
  if (!hab || !air) throw new Error("no habitat air");
  await load(page, { ...base, air: { ...base.air, [hab.id]: { ...air, smoke: 0.24 } } }, "smoky.json");
  await page.locator('[data-speed="0"]').click();
  const chip = page.locator('[data-system="air"] .chip-value');
  await expect(chip).toHaveText("Smoky");
  await expect(chip).toHaveClass(/bad/);

  // The escape vehicle's hatch, on the docking hub's west port: closed, its readout says so.
  await page.waitForTimeout(3100);
  await clickCell(page, 0, 0, -21, 0);
  await expect(page.locator("#message")).toHaveText(/Hatch closed/);
  await page.mouse.move(5, 450);
  await pointAt(page, 0, 0, -21, 0);
  await expect(page.locator("#readout")).toContainText("Docking port · hatch closed");
});

test("a click in a module's corner selects it; only beside a port's middle is it a hatch, even zoomed out (#225)", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await page.waitForTimeout(3100);
  // The docking hub's bottom-left corner: near its south hatch and its west docking port, beside neither's middle.
  await clickCell(page, 0, 0, -20, 20);
  await expect(page.locator("#inspector h2")).toHaveText("Docking hub");
  await expect(page.locator("#message")).not.toHaveText(/Hatch closed/);
  await page.keyboard.press("Escape");
  // Zoomed right out, the hatch still takes a few pixels either side of the edge.
  for (let i = 0; i < 6; i++) await page.keyboard.press("-");
  await page.waitForTimeout(300);
  const zoom = Number(await page.locator("#view").getAttribute("data-zoom"));
  expect(zoom).toBeLessThan(0.5);
  // 3.5 screen pixels inside the habitat's top edge, below the hub's south hatch.
  await pointAt(page, 0, 1, 0, -24 + 3.5 / zoom);
  await expect(page.locator("#message")).toHaveText(/Hatch: click to close it/);
});

test("a damaged slot's equipment is marked on the station, as a damaged hardpoint's is (#225)", async ({ page }) => {
  const base = createCampaign(1);
  const habitat = base.modules.find((m) => m.type === "habitat");
  if (!habitat) throw new Error("no habitat");
  const fitted = { ...base, modules: base.modules.map((m) => (m.id === habitat.id ? { ...m, slots: m.slots.map((x, i) => (i === 0 ? ("battery" as const) : x)) } : m)) };
  const marked = async () => {
    // The first slot's pip: 5 to 11 pixels in from the habitat's inset corner, at (0, 1).
    const [r, g, b] = await pixelAt(page, 0, 1, -24 + 6 + 8, -24 + 6 + 8);
    return r > 150 && r > g + 60 && r > b + 60;
  };
  await load(page, fitted, "fitted.json");
  await page.locator('[data-speed="0"]').click();
  await page.mouse.move(5, 450);
  expect(await marked()).toBe(false);
  await page.locator("#import-file").setInputFiles({ name: "damaged.json", mimeType: "application/json", buffer: Buffer.from(saveStation({ ...fitted, damaged: [`${habitat.id}:s0`] })) });
  await page.locator('[data-speed="0"]').click();
  await page.mouse.move(5, 450);
  await expect.poll(marked).toBe(true);
});

test("with no water left the Water chip says so, in red (#225)", async ({ page }) => {
  const s = createCampaign(1);
  const c = s.campaign as NonNullable<Station["campaign"]>;
  const dry = { ...s, water: Object.fromEntries(s.modules.map((m) => [m.id, 0])), campaign: { ...c, cargo: { ...c.cargo, water: 0 } } };
  await load(page, dry, "dry.json");
  await page.locator('[data-speed="0"]').click();
  const chip = page.locator('[data-system="water"] .chip-value');
  await expect(chip).toHaveText("none left");
  await expect(chip).toHaveClass(/bad/);
});

test("a leak shows in the alerts with its time to red, and in the module's pressure reading (#155)", async ({ page }) => {
  // The life support module (4) has had a small leak for 700 ticks: the whole station is losing air, and is yellow.
  await load(page, advance(withLeak(createCampaign(1), 4, "small"), 700), "leak.json");
  const alerts = page.locator("#alerts");
  await expect(alerts).toContainText("Air is being lost: 4 modules");
  await expect(alerts).toContainText(/red in about \d\.\d orbits?/);
  await expect(page.locator('[data-system="air"] .chip-value')).toHaveText("Leaking");
  await clickCell(page, 0, 2);
  await expect(page.locator("#inspector")).toContainText(/Pressure\s*\d+\.\d kPa/);
});

test("the inspector of a module with a hidden leak offers Find leak (#156)", async ({ page }) => {
  const leaking = withLeak(createCampaign(1), 4, "small");
  await load(page, leaking, "hidden-leak.json");
  await page.locator('[data-speed="0"]').click();
  await clickCell(page, 1, 4);
  await page.locator("#inspector").getByRole("button", { name: "Find leak" }).click();
  await expect(page.locator("#inspector")).toContainText("Crew are queued to search it.");
});

test("once found, Patch says why it can't go ahead without spare parts (#156)", async ({ page }) => {
  const leaking = withLeak(createCampaign(1), 4, "small");
  const found: Station = { ...leaking, leaks: leaking.leaks.map((l) => ({ ...l, found: true })) };
  await load(page, found, "found-leak.json");
  await page.locator('[data-speed="0"]').click();
  await clickCell(page, 1, 4);
  const patch = page.locator("#inspector").getByRole("button", { name: "Patch" });
  await expect(patch).toHaveAttribute("data-why", /takes 20 kg of spare parts, and the hold has 0 kg/);
  await expect(page.locator("#inspector")).toContainText("A small leak is here.");
});

test("chapter 3 opens with its briefing, then asks which side faces forward, previewing each module's exposure; it can turn later (#157, #159)", async ({ page }) => {
  const start = createCampaign(1);
  const chapter3: Station = { ...start, campaign: { ...(start.campaign as NonNullable<Station["campaign"]>), chapter: 3 } };
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator("#import-file").setInputFiles({ name: "chapter3.json", mimeType: "application/json", buffer: Buffer.from(saveStation(chapter3)) });

  // The chapter's briefing comes first (#159), warning of the crossing; the attitude pop-up waits for it.
  const briefing = page.getByRole("dialog", { name: "Chapter 3: Open for business" });
  await expect(briefing).toContainText("about 45 orbits");
  const popup = page.getByRole("dialog", { name: "Which side faces forward?" });
  await expect(popup).toBeHidden();
  await closeBriefing(page);
  await expect(popup).toBeVisible();
  await expect(page.getByRole("region", { name: "Chapter guide" })).toContainText("Choose the front");
  // Each of the four choices has a plan shaded by exposure, and no way to put it off.
  await expect(popup.locator(".attitude-choice")).toHaveCount(4);
  await expect(popup.locator('[data-attitude="east"] .attitude-plan rect.exposure-front').first()).toBeAttached();
  await expect(popup.locator('[data-attitude="east"]')).toContainText(/modules? face debris head-on/);
  await expect(page.locator("#attitude-popup-later")).toBeHidden();
  await popup.locator('[data-attitude="east"]').click();
  await expect(popup).toBeHidden();
  await expect(page.locator("#message")).toContainText("east side forward");

  // Later, turning it is a paid manoeuvre, from Mission.
  const mission = await win(page, "chapter");
  await expect(mission).toContainText("Attitude: the east side faces forward.");
  await mission.getByRole("button", { name: "Turn the station…" }).click();
  const turn = page.getByRole("dialog", { name: "Turn the station" });
  await expect(turn).toContainText("costs $8M and takes an orbit");
  await expect(turn.locator('[data-attitude="east"]')).toBeDisabled();
  await turn.locator('[data-attitude="north"]').click();
  await expect(page.locator("#message")).toContainText("no launches or dockings for an orbit");
});

test("damaged equipment shows in the inspector, with a Repair button that queues a spacewalk (#158)", async ({ page }) => {
  const start = createCampaign(1);
  const truss = start.modules.find((m) => m.type === "truss");
  if (!truss) throw new Error("no truss");
  const index = truss.hardpoints.findIndex((e) => e === "solar-panel");
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const damaged: Station = { ...start, damaged: [`${truss.id}:${index}`], campaign: { ...c, cargo: { ...c.cargo, spares: 50 } } };
  await load(page, damaged, "damaged.json");
  await page.locator('[data-speed="0"]').click();
  await clickCell(page, 0, -2);
  const inspector = page.locator("#inspector");
  await expect(inspector).toContainText("Damaged: does nothing until repaired (20 kg of spare parts, a spacewalk)");
  await inspector.getByRole("button", { name: "Repair" }).click();
  await expect(page.locator("#message")).toContainText("crew will repair it on a spacewalk");
  await expect(inspector).toContainText("Repair queued");
  const jobs = await win(page, "jobs");
  await expect(jobs).toContainText("Repair the solar panel on the truss segment");
});

test("the debris crossing counts down, and before a pass asks whether to shelter the crew (#160)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const finishing: Station = { ...start, campaign: { ...c, chapter: 2, milestonesMet: CHAPTERS[1]?.milestones.map((_, i) => i) ?? [] } };
  const turned = applyCommand(stepChapters(finishing), { type: "set-attitude", attitude: "east" });
  if (!turned.ok) throw new Error(turned.message);
  const x = (turned.station.campaign as NonNullable<Station["campaign"]>).crossing;
  if (!x) throw new Error("no crossing");
  // The first pass 0.3 orbits away: its warning comes a twentieth of an orbit in.
  const near: Station = { ...turned.station, campaign: { ...(turned.station.campaign as NonNullable<Station["campaign"]>), crossing: { ...x, at: turned.station.tick + 0.3 * TICKS_PER_ORBIT } } };
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator("#import-file").setInputFiles({ name: "crossing.json", mimeType: "application/json", buffer: Buffer.from(saveStation(near)) });
  // A save from chapter 3 shows its briefing first; the prompt waits for it.
  await closeBriefing(page);
  await expect(page.locator("#crossing")).toHaveText("in 0.3 orbits");
  await expect(page.locator("#crossing-label")).toBeVisible();

  // At its warning the game pauses and asks.
  await page.locator('[data-speed="10"]').click();
  const prompt = page.getByRole("dialog", { name: "Debris crossing: pass 1 of 3" });
  await expect(prompt).toBeVisible({ timeout: 20_000 });
  await expect(prompt).toContainText("do no jobs until the pass is over");
  await expect(page.locator('[data-speed="0"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#crossing")).toHaveText(/^pass 1 of 3 in 0\.\d\d orbits$/);
  await prompt.getByRole("button", { name: "Shelter crew" }).click();
  await expect(prompt).toBeHidden();
  await expect(page.locator("#message")).toContainText("sheltering in the escape vehicles");
  await expect(page.locator("#crossing")).toContainText("crew sheltering");
});

/** A chapter 3 station facing east, the crossing's first pass `orbits` away. */
function crossingIn(orbits: number): Station {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const finishing: Station = { ...start, campaign: { ...c, chapter: 2, milestonesMet: CHAPTERS[1]?.milestones.map((_, i) => i) ?? [] } };
  const turned = applyCommand(stepChapters(finishing), { type: "set-attitude", attitude: "east" });
  if (!turned.ok) throw new Error(turned.message);
  const x = (turned.station.campaign as NonNullable<Station["campaign"]>).crossing;
  if (!x) throw new Error("no crossing");
  return { ...turned.station, campaign: { ...(turned.station.campaign as NonNullable<Station["campaign"]>), crossing: { ...x, at: turned.station.tick + orbits * TICKS_PER_ORBIT } } };
}

test("Skip to next stops at the crossing's warning; its prompt can't be skipped past, and answering it brings the earlier speed back (#224)", async ({ page }) => {
  await load(page, crossingIn(0.6), "crossing.json");
  await page.locator('[data-speed="3"]').click();
  await page.keyboard.press("n");
  await expect(page.locator("#message")).toContainText("The debris crossing's next pass is close", { timeout: 20_000 });
  const prompt = page.getByRole("dialog", { name: "Debris crossing: pass 1 of 3" });
  await expect(prompt).toBeVisible();
  await expect(page.locator('[data-speed="0"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator("#skip-next").click();
  await expect(page.locator("#message")).toContainText("Can't skip ahead: A Decision is waiting for an answer.");
  await prompt.getByRole("button", { name: "Keep working" }).click();
  await expect(page.locator('[data-speed="3"]')).toHaveAttribute("aria-pressed", "true");
});

test("Space resumes the speed paused from, and closing a briefing brings the earlier speed back (#224)", async ({ page }) => {
  await load(page, createCampaign(7), "start.json");
  await page.locator('[data-speed="10"]').click();
  await page.locator('[data-speed="0"]').click();
  await page.keyboard.press("Space");
  await expect(page.locator('[data-speed="10"]')).toHaveAttribute("aria-pressed", "true");
  await (await win(page, "chapter")).getByRole("button", { name: "Briefing" }).click();
  await expect(page.locator('[data-speed="0"]')).toHaveAttribute("aria-pressed", "true");
  await closeBriefing(page);
  await expect(page.locator('[data-speed="10"]')).toHaveAttribute("aria-pressed", "true");
});

test("from chapter 4, the inspector shows wear with Service, and Jobs lists what's due (#164)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const finishing: Station = { ...start, campaign: { ...c, chapter: 3, milestonesMet: CHAPTERS[2]?.milestones.map((_, i) => i) ?? [] } };
  const opened = stepChapters(finishing);
  // The life support module's oxygen generator well worn; the front chosen back in chapter 3.
  const worn: Station = {
    ...opened,
    campaign: { ...(opened.campaign as NonNullable<Station["campaign"]>), attitude: "east" },
    wear: { ...opened.wear, [mountKey(4, { kind: "slot", index: 0 })]: 0.8 },
  };
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name: "worn.json", mimeType: "application/json", buffer: Buffer.from(saveStation(worn)) });
  await closeBriefing(page);

  // Jobs lists it as due for service.
  const jobs = await win(page, "jobs");
  await expect(jobs.locator(".job.due")).toContainText("Oxygen generator / CO2 scrubber in the life support module · wear 80%");

  // The inspector shows its wear; Service queues the job.
  await clickCell(page, 1, 4);
  const inspector = page.locator("#inspector");
  await expect(inspector).toContainText("Wear 80%: due for service");
  await inspector.locator('[data-service="4:s0"]').click();
  await expect(page.locator("#message")).toContainText("crew will service it");
  await expect(jobs).toContainText("Service the oxygen generator / CO2 scrubber in the life support module");

  // The Wear overlay's button is there from chapter 4, and not before.
  await expect(page.locator('#overlays [data-overlay="wear"]')).toBeVisible();
});

test("a fire pauses the game; the inspector fights it with extinguishers (#165)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const opened = advance(stepChapters({ ...start, campaign: { ...c, chapter: 3, milestonesMet: CHAPTERS[2]?.milestones.map((_, i) => i) ?? [] } }), 300);
  // A large fire in the habitat, about to spread through its open hatches.
  const lit = withFire(opened, 3);
  const burning: Station = { ...lit, fires: lit.fires.map((f) => ({ ...f, size: "large" as const, since: lit.tick - 0.23 * TICKS_PER_ORBIT })) };
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await expect(page.locator('#overlays [data-overlay="wear"]')).toBeHidden();
  await page.locator("#import-file").setInputFiles({ name: "fire.json", mimeType: "application/json", buffer: Buffer.from(saveStation(burning)) });
  await closeBriefing(page);
  await expect(page.locator("#alerts")).toContainText("Fire: large");
  // In chapter 1 there was no Wear overlay button; there is now.
  await expect(page.locator('#overlays [data-overlay="wear"]')).toBeVisible();

  // At 10× it spreads: a new fire pauses the game.
  await page.locator('[data-speed="10"]').click();
  await expect(page.locator('[data-speed="0"]')).toHaveAttribute("aria-pressed", "true", { timeout: 20_000 });
  await expect(page.locator("#alerts")).toContainText("Fire: small");

  // The inspector fights the large one: two extinguishers, quick work.
  await page.locator("#alerts").getByRole("button", { name: /Habitat.*Fire: large/ }).click();
  const inspector = page.locator("#inspector");
  await expect(inspector.locator("[data-fire]")).toContainText("A large fire is burning here");
  await inspector.getByRole("button", { name: "Fight fire" }).click();
  await expect(page.locator("#message")).toContainText("crew will fight the fire");
  await expect(await win(page, "jobs")).toContainText("Fight the fire in the habitat");
});

test("a burnt-out module shows in the inspector, and Refit queues the crew work (#166)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const opened = stepChapters({ ...start, campaign: { ...c, chapter: 3, milestonesMet: CHAPTERS[2]?.milestones.map((_, i) => i) ?? [] } });
  const oc = opened.campaign as NonNullable<Station["campaign"]>;
  // The life support module burnt out behind its hatches: offline, everything inside damaged.
  const burnt: Station = {
    ...opened,
    burntOut: [4],
    offline: [...opened.offline, 4],
    damaged: [...opened.damaged, "4:s0", "4:s1"],
    campaign: { ...oc, cargo: { ...oc.cargo, spares: 50 } },
  };
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name: "burnt.json", mimeType: "application/json", buffer: Buffer.from(saveStation(burnt)) });
  await closeBriefing(page);

  await clickCell(page, 1, 4);
  const inspector = page.locator("#inspector");
  await expect(inspector.locator("[data-burnt-out]")).toContainText("A refit takes 40 kg of spare parts (50 kg in the hold)");
  await inspector.getByRole("button", { name: "Refit" }).click();
  await expect(page.locator("#message")).toContainText("crew will refit the burnt-out module");
  await expect(await win(page, "jobs")).toContainText("Refit the burnt-out life support");
});

test("chapter 4 opens with its briefing and a first fire that pauses the game; a failure at 10× drops to 1× (#167)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const opened = stepChapters({ ...start, campaign: { ...c, chapter: 3, milestonesMet: CHAPTERS[2]?.milestones.map((_, i) => i) ?? [] } });
  // Just before the first fire is due.
  const due = advance(opened, 3 * TICKS_PER_ORBIT - 60);
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator("#import-file").setInputFiles({ name: "ch4.json", mimeType: "application/json", buffer: Buffer.from(saveStation(due)) });
  const briefing = page.getByRole("dialog", { name: /^Chapter 4/ });
  await expect(briefing).toContainText("launchers fail");
  await closeBriefing(page);

  // The first fire pauses the game; the guide and the inspector say put it out.
  await page.locator('[data-speed="1"]').click();
  await expect(page.locator('[data-speed="0"]')).toHaveAttribute("aria-pressed", "true", { timeout: 20_000 });
  await expect(page.locator(".tour-title")).toHaveText("Put it out");
  await page.locator("#alerts").getByRole("button", { name: /Fire: small/ }).click();
  await expect(page.locator("#inspector").getByRole("button", { name: "Fight fire" })).toBeVisible();

  // Later, past the first fire: a worn radiator fails at 10×, and time drops to 1×.
  const f = due.campaign?.failures as NonNullable<NonNullable<Station["campaign"]>["failures"]>;
  const { firstFireAt: _due, ...after } = f;
  const radiator = mountKey(4, { kind: "hardpoint", index: 1 });
  // Find a failure sequence where the radiator fails first, within an orbit, and load the station just before then.
  const wornFrom = (random: number): Station => ({
    ...due,
    wear: { ...Object.fromEntries(Object.keys(due.wear).map((k) => [k, 0.2])), [radiator]: 1, [mountKey(4, { kind: "slot", index: 1 })]: 0.6 },
    campaign: { ...(due.campaign as NonNullable<Station["campaign"]>), failures: { ...after, random, firstFire: "out" } },
  });
  let worn = wornFrom(1);
  let failing = worn;
  for (let random = 1; random < 50; random++) {
    worn = wornFrom(random);
    failing = worn;
    for (let i = 0; i < TICKS_PER_ORBIT && failing.damaged.length === 0; i += 10) failing = advance(failing, 10);
    if (failing.damaged.includes(radiator) && failing.fires.length === 0) break;
  }
  expect(failing.damaged).toEqual([radiator]);
  const before = advance(worn, Math.max(0, failing.tick - worn.tick - 40));
  await page.locator("#import-file").setInputFiles({ name: "worn.json", mimeType: "application/json", buffer: Buffer.from(saveStation(before)) });
  await page.locator('[data-speed="10"]').click();
  await expect(page.locator('[data-speed="1"]')).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
  await clickCell(page, 1, 4);
  const inspector = page.locator("#inspector");
  await expect(inspector.locator('[data-repair="4:1"]')).toBeVisible();
  await expect(inspector.locator('[data-service="4:s1"]')).toBeVisible();
});

test("from chapter 4 the HUD shows the Reserve; through the launch stand-down, a countdown and the news (#168)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const opened = stepChapters({ ...start, campaign: { ...c, chapter: 3, milestonesMet: CHAPTERS[2]?.milestones.map((_, i) => i) ?? [] } });
  const oc = opened.campaign as NonNullable<Station["campaign"]>;
  const f = oc.failures as NonNullable<typeof oc.failures>;
  const { firstFireAt: _due, ...past } = f;
  // Past the first fire, nothing worn, and the stand-down about to come.
  const soon: Station = {
    ...opened,
    wear: {},
    campaign: { ...oc, failures: { ...past, firstFire: "out" }, standDown: { ...(oc.standDown as NonNullable<typeof oc.standDown>), at: opened.tick + 60 } },
  };
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await expect(page.locator("#reserve")).toBeHidden();
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name: "standdown.json", mimeType: "application/json", buffer: Buffer.from(saveStation(soon)) });
  await closeBriefing(page);
  await expect(page.locator("#reserve-label")).toBeVisible();
  await expect(page.locator("#reserve")).toHaveText(/orbits?( (food|water|spare parts|extinguishers))?$/);
  await expect(page.locator("#stand-down")).toBeHidden();

  await page.locator('[data-speed="1"]').click();
  await expect(page.locator("#stand-down")).toHaveText(/^launches return in \d+\.\d orbits$/, { timeout: 20_000 });
  await expect(page.locator("#stand-down-label")).toBeVisible();
  await expect(page.locator("#ticker-text")).toContainText(/Launch failure|grounded/);
});

test("chapter 5 opens with its briefing, then the roles pop-up; the inspector shows the crew by role (#172)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const opened = stepChapters({ ...start, campaign: { ...c, chapter: 4, milestonesMet: CHAPTERS[3]?.milestones.map((_, i) => i) ?? [] } });
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator("#import-file").setInputFiles({ name: "ch5.json", mimeType: "application/json", buffer: Buffer.from(saveStation(opened)) });
  const briefing = page.getByRole("dialog", { name: /^Chapter 5/ });
  await expect(briefing).toContainText("Aster Accord");
  // The pop-up waits for the briefing.
  const roles = page.getByRole("dialog", { name: "Scientists and engineers" });
  await expect(roles).toBeHidden();
  await closeBriefing(page);
  await expect(roles).toBeVisible();
  await expect(roles).toContainText("1 scientist and 1 engineer.");
  await roles.getByRole("button", { name: "More scientists" }).click();
  await expect(roles).toContainText("2 scientists and 0 engineers.");
  await roles.getByRole("button", { name: "Fewer scientists" }).click();
  await roles.getByRole("button", { name: "Assign roles" }).click();
  await expect(roles).toBeHidden();
  await clickCell(page, 0, 2);
  await expect(page.locator("#inspector [data-roles]")).toHaveText("1 scientist, 1 engineer");
  // Move here picks a crew member by module and role (#229: the role rides on the option, not in its value).
  await clickCell(page, 0, 0);
  const picker = page.locator("#inspector [data-move-select]");
  await expect(picker.locator("option")).toHaveText([/: engineer \(1\)$/, /: scientist \(1\)$/]);
  await picker.selectOption({ index: 0 });
  await page.locator("#inspector [data-move]").click();
  await expect(page.locator("#inspector [data-roles]")).toHaveText("0 scientists, 1 engineer");
});

test("in chapter 5, Scrutiny of a bloc comes with news saying why, and a HUD row while it lasts (#175)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const opened = stepChapters({ ...start, campaign: { ...c, chapter: 4, milestonesMet: CHAPTERS[3]?.milestones.map((_, i) => i) ?? [] } });
  const oc = opened.campaign as NonNullable<Station["campaign"]>;
  const w = oc.world as NonNullable<typeof oc.world>;
  // Roles chosen, past the quiet first orbits, and Scrutiny of the Talon Compact about to come.
  const soon: Station = { ...opened, campaign: { ...oc, roles: { scientists: 1, chosen: true }, world: { ...w, quietUntil: opened.tick, scrutinyAt: opened.tick + 60, scrutinyBloc: "talon" } } };
  await load(page, soon, "scrutiny.json");
  await expect(page.locator("#scrutiny")).toBeHidden();
  await page.locator('[data-speed="1"]').click();
  await expect(page.locator("#scrutiny")).toHaveText(/^Talon Compact · \d+\.\d orbits$/, { timeout: 20_000 });
  await expect(page.locator("#scrutiny-label")).toBeVisible();
  await expect(page.locator("#ticker-text")).toContainText(/The Talon Compact is under scrutiny for/);
});

test("in chapter 5, the Escalation grounds a bloc's launch vehicles: the planner refuses them, and the HUD counts down (#176)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const opened = stepChapters({ ...start, campaign: { ...c, chapter: 4, milestonesMet: CHAPTERS[3]?.milestones.map((_, i) => i) ?? [] } });
  const oc = opened.campaign as NonNullable<Station["campaign"]>;
  // Roles chosen, and the Talon Compact's vehicles just grounded for 6 orbits.
  const grounded: Station = {
    ...opened,
    campaign: { ...oc, money: 500, roles: { scientists: 1, chosen: true }, escalation: { bloc: "talon", at: opened.tick, length: 6 * TICKS_PER_ORBIT, began: true } },
  };
  await load(page, grounded, "escalation.json");
  await expect(page.locator("#escalation-label")).toBeVisible();
  await expect(page.locator("#escalation")).toHaveText(/^Talon Compact vehicles fly in \d+\.\d orbits$/);
  const planner = (await win(page, "launches")).locator("#planner");
  const carrier = planner.locator('select[data-field="vehicle"] option[value="module-carrier"]');
  await expect(carrier).toHaveAttribute("disabled", "");
  await expect(carrier).toHaveAttribute("title", /^The Talon Compact has grounded its launch vehicles as tensions escalate/);
  await expect(carrier).toContainText("(grounded)");
  await expect(planner.locator('select[data-field="vehicle"] option[value="light-cargo"]')).toContainText("25% more, Escalation");
});

test("a save with markup in it is refused, and nothing in it reaches the page (#189)", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  const file = JSON.parse(saveStation(createCampaign(7))) as { station: { campaign: Record<string, unknown> } };
  file.station.campaign.news = [{ tick: 0, text: '<img id="injected" src="x">Hello', change: 0 }];
  await page.locator("#import-file").setInputFiles({ name: "marked.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
  await expect(page.locator("#message")).toContainText("Couldn't import marked.json");
  await expect(page.locator("#message")).toContainText("holds markup");
  await expect(page.locator("#injected")).toHaveCount(0);
});

test("overlays keep out of each other's way: a window's own button shows no summary, and the message stays clear of the window (#190)", async ({ page }) => {
  await load(page, createCampaign(7), "clear.json");
  const message = page.locator("#message");
  await expect(message).toContainText("Imported clear.json");
  const contracts = await win(page, "contracts");
  await expect(contracts).toBeVisible();
  const button = page.locator('#toolbar [data-window="contracts"]');
  await button.hover();
  await expect(button.locator(".tool-pop")).toBeHidden();
  const w = await page.locator("#window").boundingBox();
  const m = await message.boundingBox();
  if (!w || !m) throw new Error("no boxes");
  // Side by side: the message starts beyond the window's right edge.
  expect(m.x).toBeGreaterThanOrEqual(w.x + w.width);
});

test("at 1440×900 the module inspector fits the window and scrolls to its last section, and the readout keeps off the selected module (#192)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const base = createCampaign(1);
  await load(page, { ...base, campaign: { ...(base.campaign as NonNullable<typeof base.campaign>), chapter: 5, roles: { scientists: 1, chosen: true } } }, "tall.json");
  await clickCell(page, 0, 1);
  const inspector = page.locator("#inspector");
  await expect(inspector).toContainText("Habitat");
  const box = await inspector.boundingBox();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(900);
  // Its last section is reachable by scrolling the inspector itself.
  const last = inspector.locator("> *").last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  // Resting the pointer on the selected module shows no readout over it.
  await pointAt(page, 0, 1);
  await page.waitForTimeout(600);
  await expect(page.locator("#readout")).toBeHidden();
  // Another module still gets one.
  await pointAt(page, 1, 4);
  await expect(page.locator("#readout")).toBeVisible();
});

test("on the chapter 5 save no system tile cuts off its value, and money, interest and reserve keep to one line (#193)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const save = readFileSync("bench/fixtures/chapter5.json", "utf8");
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name: "chapter5.json", mimeType: "application/json", buffer: Buffer.from(save) });
  await closeBriefing(page);
  await expect(page.locator('[data-system="food"] .chip-value')).toHaveText(/orbits?$/);
  // Every tile's value fits whole.
  const cut = await page.locator("#systems .chip-value").evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent));
  expect(cut).toEqual([]);
  // Each figure is one line high, its rate or what runs out first beside it.
  for (const id of ["money", "money-flow", "public-interest", "reserve"]) {
    const box = await page.locator(`#${id}`).boundingBox();
    expect(box?.height, id).toBeLessThan(20);
  }
  await expect(page.locator("#public-interest .aside")).toHaveText(/\/orbit$/);
  // And none of them runs past the panel's edge.
  const edge = (await page.locator(".status").boundingBox()) as { x: number; width: number };
  for (const id of ["money", "money-flow", "public-interest", "reserve"]) {
    const box = (await page.locator(`#${id}`).boundingBox()) as { x: number; width: number };
    expect(box.x + box.width, id).toBeLessThanOrEqual(edge.x + edge.width);
  }
});

test("in eclipse with a shortage the HUD says what sheds next and when, and the warning goes once the shortage passes (#194)", async ({ page }) => {
  // The chapter 5 save is in eclipse, short of power: water sheds in 23 seconds.
  const loaded = loadStation(readFileSync("bench/fixtures/chapter5.json", "utf8"));
  if (!loaded.ok) throw new Error(loaded.message);
  await load(page, loaded.station, "eclipse.json");
  const warning = page.locator("#shed-soon");
  await expect(warning).toHaveText("Sheds next: Water in 23s at 1×");
  await expect(page.locator("#system-detail")).toBeHidden();
  // Later, in sunlight, nothing is about to be shed and the warning is gone.
  let later = loaded.station;
  while (statusLines(later)["shed-soon"]) later = advance(later, 100);
  await page.locator("#import-file").setInputFiles({ name: "sunlit.json", mimeType: "application/json", buffer: Buffer.from(saveStation(later)) });
  await expect(page.locator("#message")).toHaveText("Imported sunlit.json.");
  await expect(warning).toBeHidden();
});

test("every figure in the status panel shows in full, however long its line (#308)", async ({ page }) => {
  // Every occasional line at once, at its longest: a crossing's pass coming with the crew sheltering, launches grounded, a bloc's
  // vehicles grounded, one bloc under scrutiny and both spreading lies.
  const saved = loadStation(readFileSync("bench/fixtures/freeplay.json", "utf8"));
  if (!saved.ok) throw new Error(saved.message);
  const { tick } = saved.station;
  const c = saved.station.campaign as NonNullable<Station["campaign"]>;
  const later = tick + 12 * TICKS_PER_ORBIT;
  const lab = saved.station.modules.find((m) => m.crew > 0)!;
  const spacecraft = saved.station.modules.find((m) => m.type === "crew-vehicle")!;
  await load(page, {
    ...saved.station,
    campaign: {
      ...c,
      crossing: { ...c.crossing!, at: tick + 0.1 * TICKS_PER_ORBIT, passesDone: 0, through: false, sheltered: [{ from: lab.id, to: spacecraft.id, crew: lab.crew }] },
      standDown: { at: tick, length: 12 * TICKS_PER_ORBIT, began: true },
      escalation: { bloc: "talon", at: tick, length: 12 * TICKS_PER_ORBIT, began: true },
      world: { ...c.world!, scrutiny: { bloc: "talon", until: later, why: "a weapons test in orbit" }, disinformation: { aster: later, talon: later } },
    },
  }, "world.json");
  await expect(page.locator("#crossing")).toHaveText(/pass 1 of 3 in .* orbits · crew sheltering/);
  await expect(page.locator("#stand-down")).toHaveText("launches return in 12.0 orbits");
  await expect(page.locator("#escalation")).toHaveText("Talon Compact vehicles fly in 12.0 orbits");
  await expect(page.locator("#scrutiny")).toHaveText("Talon Compact · 12.0 orbits");
  await expect(page.locator("#disinformation")).toHaveText("Aster Accord · 12.0 orbits, Talon Compact · 12.0 orbits");

  // How far each figure's text reaches past the edges of the panel's list, in pixels: none does.
  const outside = () =>
    page.locator(".status .totals.campaign-only").evaluate((list) => {
      const edge = list.getBoundingClientRect();
      return [...list.querySelectorAll<HTMLElement>("dt:not([hidden]), dd:not([hidden])")].flatMap((el) => {
        const text = document.createRange();
        text.selectNodeContents(el);
        const over = Math.max(...[...text.getClientRects()].map((r) => Math.max(r.right - edge.right, edge.left - r.left)));
        return over > 0.5 ? [`${el.id || el.textContent}: ${over.toFixed(0)} px`] : [];
      });
    });
  for (const look of ["schematic", "illustrated"]) {
    await page.locator("#look").selectOption(look, { force: true });
    await expect(page.locator("#view")).toHaveAttribute("data-look", look);
    expect(await outside(), look).toEqual([]);
  }
});

test("a campaign window opens on the side of the screen away from the station (#196)", async ({ page }) => {
  await load(page, createCampaign(1), "sides.json");
  const window = page.locator("#window");
  const view = (await page.locator("#view").boundingBox()) as { x: number; width: number };
  // The station a little right of centre: the window opens on the left.
  await win(page, "launches");
  const left = (await window.boundingBox()) as { x: number; width: number };
  expect(left.x + left.width / 2).toBeLessThan(view.x + view.width / 2);
  await page.locator("#window-close").click();
  // Panned to the left of the screen: the window opens on the right.
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
  await win(page, "launches");
  const right = (await window.boundingBox()) as { x: number; width: number };
  expect(right.x + right.width / 2).toBeGreaterThan(view.x + view.width / 2);
  expect(right.x).toBeGreaterThan(left.x + left.width);
});

test("the inspector says what holds an offline module, and a cargo ship's pop-up lists its spare parts and extinguishers (#227)", async ({ page }) => {
  const base = createCampaign(7);
  const c = base.campaign as NonNullable<Station["campaign"]>;
  const lifeSupport = base.modules.find((m) => m.type === "life-support") as Station["modules"][number];
  const station: Station = {
    ...base,
    offline: [lifeSupport.id],
    temperature: { ...base.temperature, [lifeSupport.id]: 35 },
    modules: base.modules.map((m) => (m.id === lifeSupport.id ? { ...m, crew: 0 } : m)),
    campaign: { ...c, arrivals: [{ id: 1, module: "cargo-ship", cargo: { food: 0, water: 0, spares: 30, extinguishers: 2, equipment: {} } }], nextArrivalId: 2 },
  };
  await load(page, station, "offline.json");
  await page.locator('[data-speed="0"]').click();
  // Hot, so it waits to cool: not a fixed "below 30 °C" whatever took it offline.
  await clickCell(page, lifeSupport.position.x, lifeSupport.position.y);
  await expect(page.locator("#inspector h2")).toHaveText("Life support module");
  await expect(page.locator("#inspector")).toContainText("Recovers once it cools below 27 °C.");

  await (await win(page, "launches")).getByRole("button", { name: "Dock…" }).click();
  const popup = page.getByRole("dialog", { name: "Dock the cargo ship" });
  await expect(popup).toContainText("Its 30 kg of spare parts and 2 extinguishers go to the hold as soon as it docks.");
  await expect(popup).not.toContainText("food");
});

test("the Money window shows the whole news history, and the Wear mark has its swatch (#227)", async ({ page }) => {
  const base = createCampaign(7);
  const c = base.campaign as NonNullable<Station["campaign"]>;
  const news = Array.from({ length: 12 }, (_, i) => ({ tick: i, text: `Story ${i + 1}`, change: 0 }));
  await load(page, { ...base, campaign: { ...c, news } }, "news.json");
  const money = await win(page, "money");
  await expect(money.locator(".news li")).toHaveCount(12);
  await expect(money.locator(".news li").first()).toContainText("Story 12");

  const swatch = await page.evaluate(() => {
    const mark = document.createElement("span");
    mark.className = "net wear";
    document.body.append(mark);
    const colour = getComputedStyle(mark, "::before").backgroundColor;
    mark.remove();
    return colour;
  });
  expect(swatch).toBe("rgb(255, 225, 77)");
});

test("a module in red doesn't redraw the whole station every frame while its readings move (#228)", async ({ page }) => {
  const base = createCampaign(7);
  const lifeSupport = base.modules.find((m) => m.type === "life-support") as Station["modules"][number];
  // Hot and getting hotter: a red warning whose reading and time to offline change every tick.
  await load(page, { ...base, temperature: { ...base.temperature, [lifeSupport.id]: 33 } }, "warning.json");
  await page.locator('[data-speed="10"]').click();
  await expect(page.locator(`[data-system="heat"] .chip-value`)).toHaveClass(/bad/);
  const draws = async () => Number(await page.locator("#view").getAttribute("data-draws"));
  const before = await draws();
  await page.waitForTimeout(1000);
  // About 100 ticks went by; the station is drawn again only when what it shows changes.
  expect((await draws()) - before).toBeLessThan(10);
});

test("paused with a module in red, the pulse animates without working the view out again (#228)", async ({ page }) => {
  const base = createCampaign(7);
  const lifeSupport = base.modules.find((m) => m.type === "life-support") as Station["modules"][number];
  await load(page, { ...base, temperature: { ...base.temperature, [lifeSupport.id]: 33 } }, "pulse.json");
  await page.locator('[data-speed="0"]').click();
  await page.waitForTimeout(300);
  const views = async () => Number(await page.locator("#view").getAttribute("data-views"));
  const before = await views();
  await page.waitForTimeout(1000);
  expect((await views()) - before).toBeLessThan(5);
});

test("zoomed right out, the station drawing holds no labels, and a long run doesn't grow it (#228)", async ({ page }) => {
  const base = createCampaign(7);
  const lifeSupport = base.modules.find((m) => m.type === "life-support") as Station["modules"][number];
  await load(page, { ...base, temperature: { ...base.temperature, [lifeSupport.id]: 33 } }, "objects.json");
  await page.locator('[data-speed="0"]').click();
  const objects = async () => Number(await page.locator("#view").getAttribute("data-objects"));
  await page.waitForTimeout(300);
  const near = await objects();
  for (let i = 0; i < 8; i++) await page.keyboard.press("-");
  await page.waitForTimeout(300);
  const far = await objects();
  // Each module's label and figure are gone, not just faded.
  expect(far).toBeLessThan(near - base.modules.length);

  for (let i = 0; i < 8; i++) await page.keyboard.press("=");
  await page.locator('[data-speed="10"]').click();
  await page.waitForTimeout(3000);
  await page.locator('[data-speed="0"]').click();
  await page.waitForTimeout(300);
  expect(await objects()).toBeLessThanOrEqual(near + 4);
});

test("the Money and Cargo pages draw only while they're open (#229)", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="10"]').click();
  // A few ticks with every window shut: the pages stay as they started, empty.
  await expect(page.locator("#orbit-label")).toHaveText("Orbit 2", { timeout: 20_000 });
  await expect(page.locator("#economy")).toBeEmpty();
  await expect(page.locator("#cargo")).toBeEmpty();
  // Open, they're drawn at once; the status bar's money was kept up all along.
  await expect(await win(page, "money")).toContainText("Ledger");
  await expect(await win(page, "cargo")).toContainText("Supplies");
  await expect(page.locator("#money")).toHaveText(/^\$\d/);
});

test("a worn piece in the hold shows its wear, and Service there clears it before it's refitted (#230)", async ({ page }) => {
  const base = createCampaign(7);
  const c = base.campaign as NonNullable<Station["campaign"]>;
  const stocked: Station = { ...base, campaign: { ...c, cargo: { ...c.cargo, spares: 20, equipment: { radiator: 2 }, worn: { radiator: [0.6] } } } };
  await load(page, stocked, "worn-hold.json");
  await page.locator('[data-speed="0"]').click();
  const cargo = await win(page, "cargo");
  await expect(cargo.locator('[data-held-wear="radiator"]')).toHaveText("1 unworn, wear 60%");
  await cargo.locator('[data-service-held="radiator"]').click();
  await expect(page.locator("#message")).toContainText("crew will service the radiator in the hold");
  const jobs = await win(page, "jobs");
  await expect(jobs).toContainText("Service the radiator from the hold, in the habitat");
  await page.locator('[data-speed="10"]').click();
  await expect(jobs).not.toContainText("from the hold", { timeout: 20_000 });
  const after = await win(page, "cargo");
  await expect(after).toContainText("Spare parts15 kg");
  await expect(after.locator('[data-held-wear="radiator"]')).toHaveCount(0);
  await expect(after.locator('[data-service-held="radiator"]')).toHaveCount(0);
});

test("in chapter 6, the inspector shows who is fatigued, and the planner offers a crew rotation (#236)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  // Fatigue began 41 orbits ago; one of the two crew came aboard 10 orbits ago.
  const tick = 41 * TICKS_PER_ORBIT;
  const members = c.members.map((p, i) => (i === 0 ? { ...p, arrived: 31 * TICKS_PER_ORBIT } : p));
  await load(page, { ...start, tick, campaign: { ...c, chapter: 6, fatigueSince: 0, members } }, "ch6.json");
  await clickCell(page, 0, 2);
  const roster = page.locator("#inspector [data-crew-roster] > div");
  await expect(roster).toHaveText(["Crew member · 41 orbits aboard · fatigued", "Crew member · 10 orbits aboard"]);
  // Crew rotation comes back to the planner once there's crew on the launch.
  const planner = await win(page, "launches");
  await expect(planner.getByRole("checkbox", { name: /Crew rotation/ })).toHaveCount(0);
  await planner.getByRole("button", { name: "More: Crew" }).click();
  await planner.getByRole("checkbox", { name: /Crew rotation/ }).check();
  await expect(planner.getByRole("checkbox", { name: /Crew rotation/ })).toBeChecked();
});

test("in chapter 6, the inspector shows a Greenhouse's crop and its built-in grow lights (#237)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  // A Greenhouse below the life support module, its first crop a quarter grown.
  const id = start.nextModuleId;
  const greenhouse = newModule(id, { type: "greenhouse", position: { x: 1, y: 6 }, rotation: 0 });
  const station: Station = { ...start, nextModuleId: id + 1, modules: [...start.modules, greenhouse], campaign: { ...c, chapter: 6, fatigueSince: 0, crops: { [id]: { grown: TICKS_PER_ORBIT, dry: 0 } } } };
  await load(page, station, "greenhouse.json");
  await clickCell(page, 1, 6);
  await expect(page.locator("#inspector h2")).toHaveText("Greenhouse");
  await expect(page.locator("#inspector [data-crop]")).toContainText("first food in 3 orbits");
  await expect(page.locator("#inspector")).toContainText("Grow lights");
  await expect(page.locator("#inspector")).toContainText("0.23 kg of food an orbit");
});

test("in chapter 6, Launches shows the Harvester waiting to dock, with its countdown (#238)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const developed: Station = { ...start, campaign: { ...c, chapter: 6, fatigueSince: 0, developed: [...c.developed, "harvester"] } };
  // Six orbits on, the Harvester has arrived and is waiting for a port.
  const station = advance(developed, 6 * TICKS_PER_ORBIT + 1);
  await load(page, station, "harvester.json");
  const launches = await win(page, "launches");
  await expect(launches.locator("[data-harvester]")).toContainText("Waiting to dock: it leaves in");
  await expect(launches).toContainText("Harvester");
});

test("in chapter 6, the inspector shows a Workshop at work, and queues an extinguisher from spare parts (#239)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  // A Workshop below the life support module with a crew member from the habitat, ore and spare parts in the hold.
  const id = start.nextModuleId;
  const shop = { ...newModule(id, { type: "workshop", position: { x: 1, y: 6 }, rotation: 0 }), crew: 1 };
  const modules = start.modules.map((m) => (m.type === "habitat" ? { ...m, crew: m.crew - 1 } : m));
  const station: Station = { ...start, nextModuleId: id + 1, modules: [...modules, shop], campaign: { ...c, chapter: 6, fatigueSince: 0, cargo: { ...c.cargo, ore: 40, spares: 12 } } };
  await load(page, station, "workshop.json");
  await clickCell(page, 1, 6);
  await expect(page.locator("#inspector h2")).toHaveText("Workshop");
  await expect(page.locator("#inspector [data-workshop]")).toContainText("Making spare parts: 5 kg an orbit");
  await expect(page.locator("#inspector")).toContainText("40 kg in the hold");
  await page.locator("#inspector [data-make-extinguisher]").click();
  await expect(await win(page, "jobs")).toContainText("Make an extinguisher in the workshop");
});

test("in chapter 6, a Control centre lets a Workshop run at Boost, set in its inspector (#240)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  // A Workshop below the life support module, and a Control centre below the Workshop.
  const id = start.nextModuleId;
  const shop = { ...newModule(id, { type: "workshop", position: { x: 1, y: 6 }, rotation: 0 }), crew: 1 };
  const centre = newModule(id + 1, { type: "control-centre", position: { x: 2, y: 8 }, rotation: 0 });
  const modules = start.modules.map((m) => (m.type === "habitat" ? { ...m, crew: m.crew - 1 } : m));
  const station: Station = { ...start, nextModuleId: id + 2, modules: [...modules, shop, centre], campaign: { ...c, chapter: 6, fatigueSince: 0, cargo: { ...c.cargo, ore: 40 } } };
  await load(page, station, "control.json");
  await clickCell(page, 1, 6);
  await expect(page.locator("#inspector h2")).toHaveText("Workshop");
  await expect(page.locator("#inspector [data-mode-line]")).toContainText("Running at Normal");
  await page.locator('#inspector [data-mode="boost"]').click();
  await expect(page.locator('#inspector [data-mode="boost"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#inspector [data-mode-line]")).toContainText("Running at Boost. Output +25%");
});

test("in chapter 6, Research shows a Partner exclusive locked until its bloc is Favoured (#241)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  await load(page, { ...start, campaign: { ...c, chapter: 6, fatigueSince: 0 } }, "partners.json");
  const research = await win(page, "development");
  await expect(research).toContainText("Closed-loop recycler");
  await expect(research.locator("[data-exclusive]").first()).toContainText("at Favoured");
  await expect(research).toContainText("needs the Aster Accord at Favoured");
});

test("in chapter 6, the planner warns that a launch with supplies sets the self-sufficient run back (#242)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  // The run has counted 12 orbits.
  const tick = 20 * TICKS_PER_ORBIT;
  await load(page, { ...start, tick, campaign: { ...c, chapter: 6, fatigueSince: 0, runSince: 8 * TICKS_PER_ORBIT } }, "run.json");
  const planner = (await win(page, "launches")).locator("#planner");
  await planner.getByRole("button", { name: "More: Food" }).click();
  await expect(planner.locator("#planner-run")).toContainText("the self-sufficient run goes back to zero (12 of 30 orbits so far)");
});

test("Campaign complete shows the run's record, then carries on in Free play with no milestones (#243)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const complete = { orbits: 244, difficulty: "standard" as const, seed: 1, money: 108, peakInterest: 99, contracts: 41, breakthroughs: ["aster" as const], favoured: ["aster" as const] };
  await load(page, { ...start, tick: 244 * TICKS_PER_ORBIT, campaign: { ...c, chapter: 6, fatigueSince: 200 * TICKS_PER_ORBIT, complete } }, "complete.json");
  const screen = page.getByRole("dialog", { name: "Campaign complete" });
  await expect(screen).toBeVisible();
  await expect(screen.locator("#complete-record")).toContainText("Orbits244");
  await expect(screen.locator("#complete-record")).toContainText("BreakthroughsAster Accord");
  await expect(screen.locator("#complete-best")).toContainText("244 orbits");
  await screen.getByRole("button", { name: "Carry on in Free play" }).click();
  await expect(screen).toBeHidden();
  // Mission shows Free play, with no milestones.
  await expect(page.locator("#chapter [data-free-play]")).toHaveText("Free play");
  // ...and its Ambitions (#252), none met yet.
  await expect(page.locator("#chapter [data-ambitions-count]")).toHaveText("Ambitions: 0 of 8 met");
});

test("a Free play save lists the Ambitions with their progress and the record keeps those met (#252)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const tick = 300 * TICKS_PER_ORBIT;
  const complete = { orbits: 244, difficulty: "standard" as const, seed: 1, money: 108, peakInterest: 99, contracts: 41, breakthroughs: [], favoured: [], freePlay: true as const, ambitions: [{ id: "cut-the-cord" as const, orbit: 290 }], freePlayOrbits: 56 };
  const late = { since: 244 * TICKS_PER_ORBIT, met: [{ id: "cut-the-cord" as const, tick: 290 * TICKS_PER_ORBIT }] };
  await load(page, { ...start, tick, campaign: { ...c, chapter: 6, fatigueSince: 200 * TICKS_PER_ORBIT, complete, late } }, "free-play.json");
  const chapter = page.locator("#chapter");
  await expect(chapter.locator("[data-ambitions-count]")).toHaveText("Ambitions: 1 of 8 met");
  await expect(chapter.locator('[data-ambition="full-house"]')).toContainText("Full house: 12 crew aboard at once. (2 of 12 crew aboard)");
  await expect(chapter.locator('[data-ambition="cut-the-cord"]')).toContainText("✓ Cut the cord: met in orbit 290.");
  await expect(chapter.locator("[data-record]")).toContainText("Ambitions metCut the cord (orbit 290)");
});

test("in Free play, Mission shows the era and the planner refuses a cargo launch in a supply strike (#253)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const tick = 321 * TICKS_PER_ORBIT;
  const complete = { orbits: 244, difficulty: "standard" as const, seed: 1, money: 108, peakInterest: 99, contracts: 41, breakthroughs: [], favoured: [], freePlay: true as const, ambitions: [], freePlayOrbits: 77 };
  // A supply strike began 21 orbits ago: its cargo strike runs for 8 orbits from now.
  const eras = { current: { id: "supply-strike" as const, at: 300 * TICKS_PER_ORBIT, until: 350 * TICKS_PER_ORBIT }, next: { id: "launch-boom" as const, at: 360 * TICKS_PER_ORBIT }, drawn: 2 };
  const late = { since: 244 * TICKS_PER_ORBIT, met: [], eras };
  await load(page, { ...start, tick, campaign: { ...c, chapter: 6, fatigueSince: 200 * TICKS_PER_ORBIT, money: 500, complete, late } }, "strike.json");
  await expect(page.locator("#chapter [data-eras]")).toContainText("Era: Supply strike. No cargo launches fly for 8 orbits mid-era. 29 orbits left.");
  const planner = (await win(page, "launches")).locator("#planner");
  await planner.getByRole("button", { name: "More: Food" }).click();
  await expect(planner.locator("#planner-blockers")).toContainText("Cargo launch crews are on strike from orbit 321 to orbit 328");
});

test("in Free play, Research offers the Exercise kit, and the inspector says when kits keep the crew fit (#254)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const tick = 300 * TICKS_PER_ORBIT;
  const complete = { orbits: 244, difficulty: "standard" as const, seed: 1, money: 108, peakInterest: 99, contracts: 41, breakthroughs: [], favoured: [], freePlay: true as const, ambitions: [], freePlayOrbits: 56 };
  const late = { since: 244 * TICKS_PER_ORBIT, met: [], eras: { next: { id: "launch-boom" as const, at: 400 * TICKS_PER_ORBIT }, drawn: 1 } };
  // A kit in the habitat's first slot, for its two crew.
  const modules = start.modules.map((m) => (m.type === "habitat" ? { ...m, slots: m.slots.map((s, i) => (i === 0 ? ("exercise-kit" as const) : s)) } : m));
  await load(page, { ...start, tick, modules, campaign: { ...c, chapter: 6, fatigueSince: 200 * TICKS_PER_ORBIT, money: 500, complete, late } }, "gym.json");
  await clickCell(page, 0, 2);
  await expect(page.locator("#inspector [data-exercise]")).toHaveText("Fatigue comes at 0.75×: 1 exercise kit keeps all 2 crew fit.");
  const research = await win(page, "development");
  await expect(research).toContainText("Exercise kit");
});

test("in Free play, the Centrifuge ring spins up with a progress line, and Research offers the Centrifuge (#255)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const tick = 300 * TICKS_PER_ORBIT;
  const complete = { orbits: 244, difficulty: "standard" as const, seed: 1, money: 108, peakInterest: 99, contracts: 41, breakthroughs: [], favoured: [], freePlay: true as const, ambitions: [], freePlayOrbits: 56 };
  const late = { since: 244 * TICKS_PER_ORBIT, met: [], eras: { next: { id: "launch-boom" as const, at: 400 * TICKS_PER_ORBIT }, drawn: 1 } };
  // A Spin hub above the truss, and its ring halfway through spinning up.
  const hub = { id: 10, type: "spin-hub" as const, position: { x: 0, y: -5 }, rotation: 180 as const, slots: [], hardpoints: [], crew: 0 };
  const ring = { id: 11, type: "centrifuge-ring" as const, position: { x: -3, y: -6 }, rotation: 180 as const, slots: [], hardpoints: [], crew: 0, spinUntil: tick + 2 * TICKS_PER_ORBIT };
  await load(page, { ...start, tick, modules: [...start.modules, hub, ring], nextModuleId: 12, campaign: { ...c, chapter: 6, fatigueSince: 200 * TICKS_PER_ORBIT, money: 500, complete, late } }, "centrifuge.json");
  await clickCell(page, 2, -6);
  await expect(page.locator("#inspector h2")).toHaveText("Centrifuge ring");
  await expect(page.locator("#inspector [data-spin-up]")).toContainText("Spinning up · 50%");
  await expect(page.locator("#inspector")).toContainText("Its beds can be used once it's spun up.");
  const research = await win(page, "development");
  await expect(research).toContainText("Centrifuge");
});

test("in Free play, a Deep-space dish with no radiator on its module says why it's off, and Research offers it (#256)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const tick = 300 * TICKS_PER_ORBIT;
  const complete = { orbits: 244, difficulty: "standard" as const, seed: 1, money: 108, peakInterest: 99, contracts: 41, breakthroughs: [], favoured: [], freePlay: true as const, ambitions: [], freePlayOrbits: 56 };
  const late = { since: 244 * TICKS_PER_ORBIT, met: [], eras: { next: { id: "launch-boom" as const, at: 400 * TICKS_PER_ORBIT }, drawn: 1 } };
  // The dish across the truss's east face, the west face's radiator taken off.
  const modules = start.modules.map((m) => (m.type === "truss" ? { ...m, hardpoints: ["deep-space-dish" as const, "solar-panel" as const, null, null] } : m));
  await load(page, { ...start, tick, modules, campaign: { ...c, chapter: 6, attitude: "north", money: 500, complete, late } }, "dish.json");
  await clickCell(page, 0, -2);
  await expect(page.locator("#inspector [data-dish-idle]")).toHaveText("Off: it needs a radiator on this module to shed its heat");
  const research = await win(page, "development");
  await expect(research).toContainText("Deep-space dish");
});

test("in Free play, a Spaceport joins above the truss, and Research offers it (#257)", async ({ page }) => {
  const start = createCampaign(1);
  const c = start.campaign as NonNullable<Station["campaign"]>;
  const tick = 300 * TICKS_PER_ORBIT;
  const complete = { orbits: 244, difficulty: "standard" as const, seed: 1, money: 108, peakInterest: 99, contracts: 41, breakthroughs: [], favoured: [], freePlay: true as const, ambitions: [], freePlayOrbits: 56 };
  const late = { since: 244 * TICKS_PER_ORBIT, met: [], eras: { next: { id: "launch-boom" as const, at: 400 * TICKS_PER_ORBIT }, drawn: 1 } };
  // The Spaceport's south port on the truss's north port.
  const port = { id: 10, type: "spaceport" as const, position: { x: -1, y: -5 }, rotation: 0 as const, slots: [], hardpoints: [], crew: 0 };
  await load(page, { ...start, tick, modules: [...start.modules, port], nextModuleId: 11, campaign: { ...c, chapter: 6, money: 500, complete, late } }, "spaceport.json");
  await clickCell(page, -1, -5);
  await expect(page.locator("#inspector h2")).toHaveText("Spaceport");
  const research = await win(page, "development");
  await expect(research).toContainText("Spaceport");
});
