// Smoke tests: the game loads, builds, runs and shows an overlay in a real browser.
import { expect, test, type Page } from "@playwright/test";
import {
  advance,
  applyCommand,
  capabilityOf,
  CONTRACT_TEMPLATES,
  contractById,
  generateContract,
  sponsorsFor,
  createCampaign,
  DOCKING_TICKS,
  dockingSpots,
  hardpointsOf,
  LAUNCH_TRANSIT_ORBITS,
  LAUNCH_WINDOW_ORBITS,
  saveStation,
  TICKS_PER_ORBIT,
  type Command,
  type Station,
} from "../src/sim";
import { palette } from "../src/view/palette";
import { PNG } from "pngjs";
import { hex, near, pixelAt, screenPoint } from "./pixels";

/** Clicks the centre of grid cell (x, y), at the current camera and zoom. */
async function clickCell(page: Page, x: number, y: number): Promise<void> {
  const point = await screenPoint(page, x, y);
  await page.mouse.click(point.x, point.y);
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Start each test from a clean station.
  // A first visit unless the test says otherwise; the tour is skipped except in its own test.
  const firstPlay = test.info().title.includes("first visit");
  await page.addInitScript((tourDone) => {
    if (!sessionStorage.getItem("e2e-started")) {
      localStorage.clear();
      if (tourDone) localStorage.setItem("orbitwright.tour", "done");
      sessionStorage.setItem("e2e-started", "1");
    }
  }, !firstPlay);
  await page.goto("/");
  await expect(page.locator("#view canvas")).toBeVisible();
  // A first visit opens the start screen; most tests play the sandbox.
  const start = page.getByRole("dialog", { name: "New game" });
  await expect(start).toBeVisible();
  if (!test.info().title.includes("campaign")) await start.getByRole("button", { name: /^Sandbox/ }).click();
  (page as unknown as { errors: string[] }).errors = errors;
});

/** A campaign opens with mission control's briefing over the middle of the screen: read it and begin. */
async function closeBriefing(page: Page): Promise<void> {
  await page.getByRole("dialog", { name: /^Chapter \d/ }).getByRole("button", { name: "Begin" }).click();
}

/** Opens a campaign window from the bottom bar (if it isn't open already) and returns its contents. */
async function win(page: Page, id: "chapter" | "contracts" | "launches" | "jobs" | "development" | "cargo" | "money") {
  const button = page.locator(`#toolbar [data-window="${id}"]`);
  if ((await button.getAttribute("aria-pressed")) !== "true") await button.click();
  return page.locator(id === "money" ? "#economy" : `#${id}`);
}

test.afterEach(async ({ page }) => {
  expect((page as unknown as { errors: string[] }).errors).toEqual([]);
});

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

test("first visit shows the tour; skipping it sticks across a reload", async ({ page }) => {
  const tour = page.getByRole("region", { name: "Tour" });
  await expect(tour).toBeVisible();
  await expect(tour).toContainText("Welcome to Orbitwright");
  await tour.getByRole("button", { name: "Start" }).click();
  await expect(tour).toContainText("Power first");

  await tour.getByRole("button", { name: "Skip tour" }).click();
  await expect(tour).toBeHidden();
  await page.reload();
  await expect(page.locator("#view canvas")).toBeVisible();
  await expect(tour).toBeHidden();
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

test("starts a campaign from the start screen, with money and no build tools", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);

  await expect(page.locator("#mode-label")).toHaveText(/Campaign/);
  await expect(page.locator("#money")).toHaveText("$100.0M");
  await expect(page.locator("#crew-total")).toHaveText("2 / 4 beds");
  await expect(page.locator("#public-interest")).toHaveText("30.0 / 100");
  await expect(page.locator("#food")).toHaveText(/^6\d orbits$/);
  await expect(await win(page, "money")).toContainText("settle at the end of each orbit");
  await expect(await win(page, "cargo")).toContainText("Supplies");
  await expect(page.getByRole("button", { name: /^Habitat/ })).toBeHidden();
  await expect(page.getByRole("region", { name: "Tour" })).toBeHidden();

  // Building by key is refused, and says why.
  await page.keyboard.press("3");
  await expect(page.locator("#message")).toContainText("arrive by launch");

  // It survives a reload as a campaign.
  await page.reload();
  await expect(page.locator("#money")).toHaveText("$100.0M");
  await expect(page.getByRole("dialog", { name: "New game" })).toBeHidden();
});

test("in a campaign, orders a launch, cancels it, and queues a removal job", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator("[data-speed=\"0\"]").click();

  // Plan a launch with a lab rack and some food, and order it.
  await (await win(page, "launches")).getByRole("button", { name: "Plan a launch…" }).click();
  const planner = page.getByRole("dialog", { name: "Plan a launch" });
  await planner.getByRole("button", { name: "More: Lab rack" }).click();
  await planner.getByRole("button", { name: "More: Food" }).click();
  await expect(planner).toContainText("510 / 3000 kg");
  await planner.getByRole("button", { name: /^Order for/ }).click();
  await expect(planner).toBeHidden();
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

test("in a campaign, docks a module that has arrived at the port the player picks", async ({ page }) => {
  // A campaign with a lab waiting in the dock queue, as if its launch had arrived.
  const base = createCampaign(7);
  const campaign = base.campaign as NonNullable<typeof base.campaign>;
  const waiting = { ...base, campaign: { ...campaign, arrivals: [{ id: 1, module: "lab" as const }], nextArrivalId: 2 } };
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name: "waiting.json", mimeType: "application/json", buffer: Buffer.from(saveStation(waiting)) });
  await closeBriefing(page);
  await expect((await win(page, "launches"))).toContainText("waiting for a port");

  // Dock it below the life support module, at its south port.
  await (await win(page, "launches")).getByRole("button", { name: "Dock…" }).click();
  await clickCell(page, 1, 6);
  await expect(page.locator("#message")).toContainText("is docking");
  await expect((await win(page, "launches"))).not.toContainText("waiting for a port");
});

test("in a campaign, a cargo ship arrives, docks where the pop-up says, is unloaded and leaves", async ({ page }) => {
  // A light cargo launch moments from arriving, with lab racks and a battery aboard (about 2 s of unloading at 10×).
  const arrives = (LAUNCH_WINDOW_ORBITS + LAUNCH_TRANSIT_ORBITS) * TICKS_PER_ORBIT;
  const ordered = applyCommand(createCampaign(7), {
    type: "order-launch",
    vehicle: "light-cargo",
    window: LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT,
    manifest: { equipment: { "lab-rack": 4, battery: 1 }, food: 30, water: 0 },
  });
  if (!ordered.ok) throw new Error(ordered.message);
  const soon = advance(ordered.station, arrives - 30);
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name: "soon.json", mimeType: "application/json", buffer: Buffer.from(saveStation(soon)) });
  await closeBriefing(page);

  // It arrives: the pop-up asks where to dock it. Later leaves it waiting; Dock… in Launches brings the pop-up back.
  await page.locator('[data-speed="1"]').click();
  const popup = page.getByRole("dialog", { name: "Dock the cargo ship" });
  await expect(popup).toBeVisible({ timeout: 15_000 });
  await expect(popup).toContainText("Its 30 kg of food goes to the hold");
  await popup.getByRole("button", { name: "Later" }).click();
  await expect(popup).toBeHidden();
  await expect((await win(page, "launches"))).toContainText("waiting for a docking port");
  await (await win(page, "launches")).getByRole("button", { name: "Dock…" }).click();
  await expect(popup).toBeVisible();

  // The one free docking port: the hub's east one.
  await popup.getByRole("button", { name: "Docking hub · east docking port" }).hover();
  await popup.getByRole("button", { name: "Docking hub · east docking port" }).click();
  await expect(popup).toBeHidden();
  await expect(page.locator("#message")).toContainText("cargo ship is docking");

  // Its inspector shows what's aboard; it docks, crew unload it, and it leaves.
  await page.locator('[data-speed="0"]').click();
  await clickCell(page, 1, 0);
  await expect(page.locator("#inspector")).toContainText("to the hold on docking");
  await expect(page.locator("#inspector")).toContainText("Lab rack");
  await page.locator('[data-speed="10"]').click();
  await expect(page.locator("#inspector")).toContainText("Unloading", { timeout: 20_000 });
  await expect(page.locator("#ticker-text")).toContainText("has left", { timeout: 20_000 });
  await expect((await win(page, "cargo"))).toContainText("Battery");
});

test("in a campaign, a crew capsule's pop-up offers only the free docking ports, and docks it", async ({ page }) => {
  // A crew capsule waiting in the dock queue, as if its launch had arrived.
  const base = createCampaign(7);
  const campaign = base.campaign as NonNullable<typeof base.campaign>;
  const waiting = { ...base, campaign: { ...campaign, arrivals: [{ id: 1, module: "crew-vehicle" as const, crew: 1 }], nextArrivalId: 2 } };
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name: "capsule.json", mimeType: "application/json", buffer: Buffer.from(saveStation(waiting)) });
  await closeBriefing(page);

  // Dock… in Launches opens the pop-up: the one free docking port, and no module ports.
  await (await win(page, "launches")).getByRole("button", { name: "Dock…" }).click();
  const popup = page.getByRole("dialog", { name: "Dock the crew capsule" });
  await expect(popup).toContainText("1 new crew");
  await expect(popup.locator("[data-spot]")).toHaveCount(1);
  await popup.getByRole("button", { name: "Docking hub · east docking port" }).click();
  await expect(page.locator("#message")).toContainText("escape vehicle is docking");
});

test("in a campaign, orders a crew launch, within the room the station has", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await expect(page.locator("#seats")).toHaveText("4 (crew cap 4)");

  await (await win(page, "launches")).getByRole("button", { name: "Plan a launch…" }).click();
  const planner = page.getByRole("dialog", { name: "Plan a launch" });
  await planner.locator('select[data-field="vehicle"]').selectOption("crew-capsule");
  await planner.getByRole("button", { name: "More: Crew" }).click();
  await planner.getByRole("button", { name: "More: Crew" }).click();
  await planner.getByRole("button", { name: /^Order for/ }).click();
  await expect(planner).toBeHidden();
  await expect((await win(page, "launches"))).toContainText("Crew capsule");
});

test("in a campaign, runs a research contract's experiment in a lab rack", async ({ page }) => {
  // A lab below the life support module with two lab racks and both crew, and a research contract on the board.
  const base = createCampaign(7);
  const campaign = base.campaign as NonNullable<typeof base.campaign>;
  const lab = {
    id: base.nextModuleId,
    type: "lab" as const,
    position: { x: 1, y: 6 },
    rotation: 0 as const,
    slots: ["lab-rack", "lab-rack", null, null] as (typeof base.modules)[number]["slots"],
    hardpoints: [null, null] as (typeof base.modules)[number]["hardpoints"],
    crew: 2,
  };
  const modules = [...base.modules.map((m) => (m.type === "habitat" ? { ...m, crew: 0 } : m)), lab];
  const ready = { ...base, modules, nextModuleId: lab.id + 1, campaign: { ...campaign, chapter: 2, board: [{ offerId: 50, contract: contractById("cool-flames") }] } };
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name: "ready.json", mimeType: "application/json", buffer: Buffer.from(saveStation(ready)) });
  await closeBriefing(page);

  const contracts = (await win(page, "contracts"));
  await contracts.locator(".offer", { hasText: "Cool flames" }).getByRole("button", { name: "Accept" }).click();
  await contracts.getByLabel("Rack for Cool flames").selectOption({ index: 1 });
  await expect(contracts).toContainText("Rack tended by crew");
  await page.locator('[data-speed="10"]').click();
  await expect(contracts).toContainText(/Quality 100%/);
});

test("in a campaign, picks a reward when accepting a contract that offers a choice", async ({ page }) => {
  const base = createCampaign(7);
  const campaign = base.campaign as NonNullable<typeof base.campaign>;
  const choosing = {
    ...contractById("sleep-study"),
    rewardChoices: [
      { kind: "money" as const, money: 6 },
      { kind: "interest" as const, publicInterest: 3 },
      { kind: "discount" as const, unlock: "airlock-module" as const, money: 9 },
    ],
  };
  const offered = { ...base, campaign: { ...campaign, board: [{ offerId: 60, contract: choosing }] } };
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name: "offered.json", mimeType: "application/json", buffer: Buffer.from(saveStation(offered)) });
  await closeBriefing(page);

  // One button per reward on offer; take the money off the airlock module.
  const contracts = await win(page, "contracts");
  const offer = contracts.locator(".offer", { hasText: "Sleep study" });
  await expect(offer.getByRole("button")).toHaveText(["Take $6.0M", "Take +3 interest", "Take $9.0M off the airlock module"]);
  await offer.getByRole("button", { name: "Take $9.0M off the airlock module" }).click();
  await expect(contracts.locator(".running")).toContainText("pays $9.0M off the airlock module");
});

test("in a campaign, Contracts shows the standing with each offer's sponsor", async ({ page }) => {
  const base = createCampaign(7);
  const campaign = base.campaign as NonNullable<typeof base.campaign>;
  const thermal = contractById("thermal-soak");
  const offered = {
    ...base,
    campaign: {
      ...campaign,
      board: [
        { offerId: 80, contract: contractById("sleep-study") },
        { offerId: 81, contract: thermal },
      ],
      standing: { "Halden Biomedical": 2 },
    },
  };
  await load(page, offered, "standing.json");
  const contracts = await win(page, "contracts");
  await expect(contracts.locator(".offer", { hasText: "Sleep study" }).locator(".standing")).toHaveText("favoured");
  await expect(contracts.locator(".offer", { hasText: thermal.title }).locator(".standing")).toHaveText("new");
});

test("in a campaign, a layout-based contract is offered, accepted, and shows its hold's light", async ({ page }) => {
  const base = createCampaign(7);
  const c = base.campaign as NonNullable<typeof base.campaign>;
  const template = CONTRACT_TEMPLATES.find((t) => t.id === "visiting-vehicle");
  if (!template) throw new Error("no visiting-vehicle template");
  const contract = { ...generateContract(template, capabilityOf(base), sponsorsFor(7), () => 0, 90), title: "Docking trial" };
  await load(page, { ...base, campaign: { ...c, board: [{ offerId: 90, contract }] } }, "layout.json");
  const contracts = await win(page, "contracts");
  const offer = contracts.locator(".offer", { hasText: "Docking trial" });
  await expect(offer).toContainText("1 docking port free");
  await offer.locator("button[data-accept]").first().click();
  const hold = contracts.locator(".running", { hasText: "Docking trial" }).locator(".hold");
  await expect(hold).toContainText("1 docking port free");
  await expect(hold.locator(".light.good")).toHaveCount(1);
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

test("a campaign opens with chapter 1's briefing, milestones and guided first steps", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  const briefing = page.getByRole("dialog", { name: "Chapter 1: Seed" });
  await expect(briefing).toContainText("Welcome aboard");
  await briefing.getByRole("button", { name: "Begin" }).click();
  await expect(briefing).toBeHidden();

  await expect((await win(page, "chapter"))).toContainText("Keep the 2 crew safe for 3 orbits");
  const guide = page.getByRole("region", { name: "Chapter guide" });
  await expect(guide).toContainText("Take a contract");
  await (await win(page, "contracts")).locator(".offer", { hasText: "Sleep study" }).getByRole("button", { name: "Accept" }).click();
  await expect(guide).toContainText("Plan a launch");

  // The briefing can be read again, and stays read across a reload.
  await (await win(page, "chapter")).getByRole("button", { name: "Briefing" }).click();
  await expect(briefing).toBeVisible();
  await briefing.getByRole("button", { name: "Begin" }).click();
  await page.reload();
  await expect((await win(page, "chapter"))).toContainText("Chapter 1: Seed");
  await expect(briefing).toBeHidden();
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
  await (await win(page, "launches")).getByRole("button", { name: "Plan a launch…" }).click();
  const planner = page.getByRole("dialog", { name: "Plan a launch" });
  await planner.locator('select[data-field="vehicle"]').selectOption("module-carrier");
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

// Docking ports running out (#55): stations prepared in the core, then loaded.

/** Applies commands, failing the test if the game refuses one. */
function play(station: Station, ...commands: Command[]): Station {
  return commands.reduce((s, c) => {
    const result = applyCommand(s, c);
    if (!result.ok) throw new Error(result.message);
    return result.station;
  }, station);
}

/** A campaign whose 2 new crew have just docked their capsule beside the old escape vehicle, the decision waiting. */
let crewDocked: Station | undefined;
function withNewCrew(): Station {
  if (crewDocked) return crewDocked;
  const base = createCampaign(7);
  const rich = { ...base, campaign: { ...(base.campaign as NonNullable<Station["campaign"]>), money: 1000 } };
  const window = LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT;
  const here = advance(play(rich, { type: "order-launch", vehicle: "crew-capsule", window, manifest: { equipment: {}, food: 0, water: 0, crew: 2 } }), window + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT);
  const arrival = here.campaign?.arrivals[0]?.id ?? 0;
  crewDocked = advance(play(here, { type: "dock", arrivalId: arrival, position: { x: 1, y: 0 }, rotation: 180 }), DOCKING_TICKS);
  return crewDocked;
}

async function load(page: Page, station: Station, name: string): Promise<void> {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(saveStation(station)) });
  await closeBriefing(page);
}

test("in a campaign, new crew's pop-up: keep the old escape vehicle", async ({ page }) => {
  await load(page, withNewCrew(), "crew.json");
  const popup = page.getByRole("dialog", { name: "New crew aboard" });
  await expect(popup).toBeVisible();
  await expect(popup).toContainText("8 escape seats for 4 crew");
  await popup.getByRole("button", { name: /^Keep it/ }).click();
  await expect(popup).toBeHidden();
  await expect(page.locator("#message")).toContainText("Both escape vehicles stay docked");
  await expect(page.locator("#seats")).toHaveText("8 (crew cap 4)");
});

test("in a campaign, new crew's pop-up: Later, then send the old escape vehicle home from Launches", async ({ page }) => {
  await load(page, withNewCrew(), "crew.json");
  const popup = page.getByRole("dialog", { name: "New crew aboard" });
  await popup.getByRole("button", { name: "Later" }).click();
  await expect(popup).toBeHidden();
  await expect(page.locator('#toolbar [data-window="launches"] .tool-badge')).toHaveClass(/alert/);
  await (await win(page, "launches")).getByRole("button", { name: "Decide…" }).click();
  await popup.getByRole("button", { name: /^Send it home empty/ }).click();
  await expect(popup).toBeHidden();
  await expect(page.locator("#message")).toContainText("going home empty");
  await expect(page.locator("#seats")).toHaveText("4 (crew cap 4)");
});

test("in a campaign, with every docking port taken: the planner warns, and a cargo ship waits in orbit", async ({ page }) => {
  // Both escape vehicles kept, so both of the hub's docking ports are taken; a cargo ship is waiting.
  const kept = play(withNewCrew(), { type: "decide-crew", decisionId: withNewCrew().campaign?.decisions[0]?.id ?? 0, sendHome: null });
  const c = kept.campaign as NonNullable<Station["campaign"]>;
  const full = { ...kept, campaign: { ...c, arrivals: [{ id: 50, module: "cargo-ship" as const, cargo: { food: 20, water: 0, equipment: {} } }], nextArrivalId: 51 } };
  await load(page, full, "full.json");

  await (await win(page, "launches")).getByRole("button", { name: "Dock…" }).click();
  const popup = page.getByRole("dialog", { name: "Dock the cargo ship" });
  await expect(popup).toContainText("No docking port is free");
  await popup.getByRole("button", { name: "Later" }).click();

  await (await win(page, "launches")).getByRole("button", { name: "Plan a launch…" }).click();
  const planner = page.getByRole("dialog", { name: "Plan a launch" });
  await planner.getByRole("button", { name: "More: Food" }).click();
  await expect(planner.locator("#planner-ports")).toHaveText("0");
  await expect(planner).toContainText("None will be free");
});

test("in a campaign, a docked cargo ship can be sent home from its inspector", async ({ page }) => {
  const base = createCampaign(7);
  const waiting = { ...base, campaign: { ...(base.campaign as NonNullable<Station["campaign"]>), arrivals: [{ id: 1, module: "cargo-ship" as const, cargo: { food: 10, water: 0, equipment: { "lab-rack": 4 } } }], nextArrivalId: 2 } };
  const spot = dockingSpots(waiting, 1)[0];
  if (!spot) throw new Error("no free docking port");
  await load(page, advance(play(waiting, { type: "dock", arrivalId: 1, ...spot }), DOCKING_TICKS), "ship.json");

  await clickCell(page, 1, 0);
  await page.locator("#inspector").getByRole("button", { name: /^Send home/ }).click();
  await expect(page.locator("#message")).toContainText("on its way home");
  await expect(page.locator("#inspector")).toBeHidden();
  await expect(page.locator("#ticker-text")).toContainText("sent home early, with 4 pieces");
});

// Crew rotation and the docking node (#56).

test("in a campaign, a crew rotation already ordered still docks, hands over, and the old crew go home", async ({ page }) => {
  // The planner no longer offers rotation (hidden until long-stay effects), but one already ordered still runs.
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await (await win(page, "launches")).getByRole("button", { name: "Plan a launch…" }).click();
  const planner = page.getByRole("dialog", { name: "Plan a launch" });
  await planner.locator('select[data-field="vehicle"]').selectOption("crew-capsule");
  await expect(planner.getByRole("checkbox", { name: /Crew rotation/ })).toHaveCount(0);
  await planner.getByRole("button", { name: "Close" }).click();

  // A rotation launch moments from arriving.
  const base = createCampaign(7);
  const window = LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT;
  const ordered = play(base, { type: "order-launch", vehicle: "crew-capsule", window, manifest: { equipment: {}, food: 0, water: 0, crew: 2, rotation: true } });
  await page.locator("#import-file").setInputFiles({ name: "rotation.json", mimeType: "application/json", buffer: Buffer.from(saveStation(advance(ordered, window + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT - 20))) });
  await closeBriefing(page);
  await page.locator('[data-speed="1"]').click();
  const dock = page.getByRole("dialog", { name: "Dock the crew capsule" });
  await expect(dock).toBeVisible({ timeout: 15_000 });
  await dock.getByRole("button", { name: "Docking hub · east docking port" }).click();

  // Docked: the pop-up says who leaves, when, and from which port; pick the old vehicle.
  await page.locator('[data-speed="10"]').click();
  const rotation = page.getByRole("dialog", { name: "Crew rotation" });
  await expect(rotation).toBeVisible({ timeout: 20_000 });
  await page.locator('[data-speed="0"]').click();
  await expect(rotation).toContainText("2 new crew have arrived to replace 2 of the old");
  await expect(rotation).toContainText("freeing the docking hub's west docking port");
  await rotation.getByRole("button", { name: /west docking port/ }).click();
  await expect(rotation).toBeHidden();

  // After the handover they go home, and the port is free.
  await page.locator('[data-speed="10"]').click();
  await expect(page.locator("#ticker-text")).toContainText("gone home in the old escape vehicle", { timeout: 20_000 });
  await expect(page.locator("#crew-total")).toHaveText("2 / 4 beds");
});

test("in a campaign, develops the docking node in chapter 2", async ({ page }) => {
  const base = createCampaign(7);
  await load(page, { ...base, campaign: { ...(base.campaign as NonNullable<Station["campaign"]>), chapter: 2 } }, "chapter2.json");
  const development = await win(page, "development");
  await development.locator(".contract", { hasText: "Docking node" }).getByRole("button", { name: "Develop" }).click();
  await expect(page.locator("#money")).toHaveText("$80.0M");
  await expect(development.locator(".contract", { hasText: "Docking node" })).toContainText("ready at orbit");
});

test("in a campaign, a docking node joins at a module port and offers two more docking ports", async ({ page }) => {
  const base = createCampaign(7);
  const waiting = {
    ...base,
    campaign: { ...(base.campaign as NonNullable<Station["campaign"]>), arrivals: [{ id: 1, module: "docking-node" as const }, { id: 2, module: "cargo-ship" as const, cargo: { food: 10, water: 0, equipment: {} } }], nextArrivalId: 3 },
  };
  await load(page, waiting, "node.json");

  // A module docks by pointing at a port: below the life support module.
  await (await win(page, "launches")).locator(".launch", { hasText: "Docking node" }).getByRole("button", { name: "Dock…" }).click();
  await clickCell(page, 1, 6);
  await expect(page.locator("#message")).toContainText("docking node is docking");
  await page.locator('[data-speed="10"]').click();
  await expect(page.locator("#ticker-text")).toContainText("docking node has docked", { timeout: 20_000 });
  await page.locator('[data-speed="0"]').click();

  // The cargo ship now has three docking ports to choose from.
  await (await win(page, "launches")).locator(".launch", { hasText: "Cargo ship" }).getByRole("button", { name: "Dock…" }).click();
  const popup = page.getByRole("dialog", { name: "Dock the cargo ship" });
  await expect(popup.locator("[data-spot]")).toHaveCount(3);
  await popup.getByRole("button", { name: "Docking node · west docking port" }).click();
  await expect(page.locator("#message")).toContainText("cargo ship is docking");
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

test("in a campaign, once the first steps are done the guide lists what's left of the chapter", async ({ page }) => {
  // The first steps done: a contract taken, a launch arrived, something installed.
  const base = createCampaign(7);
  const offer = base.campaign?.board.find((o) => o.contract.id === "sleep-study")?.offerId ?? 0;
  const taken = play(base, { type: "accept-contract", offerId: offer });
  const c = taken.campaign as NonNullable<Station["campaign"]>;
  await load(page, advance({ ...taken, campaign: { ...c, record: { launchesArrived: 1, installs: 1 } } }, 1), "steps.json");

  const guide = page.getByRole("region", { name: "Chapter guide" });
  await expect(guide).toContainText("Still to do");
  await expect(guide).toContainText("2 of 4 milestones done");
  await expect(guide).toContainText("Keep the 2 crew safe for 3 orbits");
  await expect(guide).not.toContainText("Get a first launch to the station");
});

test("starting a sandbox closes a campaign's waiting crew pop-up", async ({ page }) => {
  await load(page, withNewCrew(), "crew.json");
  await expect(page.getByRole("dialog", { name: "New crew aboard" })).toBeVisible();
  await page.getByRole("button", { name: "New game…" }).click();
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Sandbox/ }).click();
  await expect(page.getByRole("dialog", { name: "New crew aboard" })).toBeHidden();
});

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

// A board the station can meet (#71).

test("in a campaign, in chapter 2 before a lab, research shows as one greyed teaser, and the board tops up each orbit", async ({ page }) => {
  test.setTimeout(90_000);
  // A chapter 2 campaign just after a full redraw that included a teaser.
  let ready: Station | undefined;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const base = createCampaign(seed);
    const two = advance({ ...base, campaign: { ...(base.campaign as NonNullable<Station["campaign"]>), chapter: 2 } }, 4 * TICKS_PER_ORBIT);
    if (two.campaign?.board.some((o) => o.teaser)) {
      ready = two;
      break;
    }
  }
  if (!ready) throw new Error("no seed drew a teaser");
  await load(page, ready, "teaser.json");

  const contracts = await win(page, "contracts");
  const teaser = contracts.locator(".offer.teaser");
  await expect(teaser).toHaveCount(1);
  await expect(teaser).toContainText("Needs a lab");
  await expect(teaser.getByRole("button", { name: "Accept" })).toBeDisabled();

  // Take every offer it can meet; within an orbit the board is topped up again.
  const open = contracts.locator(".offer:not(.teaser)");
  while ((await open.count()) > 0) await open.first().locator("button[data-accept]").first().click();
  await page.locator('[data-speed="10"]').click();
  await expect(open.first()).toBeVisible({ timeout: 30_000 });
});

// Contract progress, outcome notices, and pausing for decisions (#70).

/** A campaign with Sleep study accepted and running, `ticksIn` ticks after acceptance. */
function sleepStudy(ticksIn: number, crewless = false): Station {
  const base = createCampaign(7);
  const offer = base.campaign?.board.find((o) => o.contract.id === "sleep-study")?.offerId ?? 0;
  const running = advance(play(base, { type: "accept-contract", offerId: offer }), ticksIn);
  return crewless ? { ...running, modules: running.modules.map((m) => ({ ...m, crew: 0 })) } : running;
}

test("in a campaign, a running contract shows its time used, a light per hold, and a met contract's notice", async ({ page }) => {
  // Sleep study: 6 orbits, nearly all used.
  await load(page, sleepStudy(6 * TICKS_PER_ORBIT - 300), "sleep.json");
  await page.locator('[data-speed="0"]').click();
  const contracts = await win(page, "contracts");
  const running = contracts.locator(".running", { hasText: "Sleep study" });
  await expect(running.locator(".contract-bar")).toHaveAttribute("title", /9\d% of its 6 orbits used/);
  await expect(running.locator(".hold .light.good")).toHaveCount(1);

  await page.locator('[data-speed="10"]').click();
  const notice = page.locator(".notice.outcome.met");
  await expect(notice).toContainText("Sleep study met: +$", { timeout: 15_000 });
  await notice.getByRole("button", { name: "Contracts" }).click();
  await expect(page.locator("#window")).toBeVisible();
});

test("in a campaign, abandoning a contract shows its outcome notice", async ({ page }) => {
  await load(page, sleepStudy(TICKS_PER_ORBIT), "abandon.json");
  const contracts = await win(page, "contracts");
  await contracts.locator(".running", { hasText: "Sleep study" }).getByRole("button", { name: "Abandon" }).click();
  await expect(page.locator(".notice.outcome.failed")).toContainText("✕ Sleep study abandoned: −$1.0M.");
  await expect(contracts.locator(".running")).toHaveCount(0);
});

test("in a campaign, a broken hold shows red, and a failed contract's notice says why and stays", async ({ page }) => {
  // Everyone out of the station: Sleep study's crew hold breaks.
  await load(page, sleepStudy(TICKS_PER_ORBIT, true), "broken.json");
  await page.locator('[data-speed="10"]').click();
  const contracts = await win(page, "contracts");
  await expect(contracts.locator(".hold .light.bad")).toHaveCount(1, { timeout: 10_000 });
  await expect(contracts.locator(".hold.bad")).toContainText("broken");

  const notice = page.locator(".notice.outcome.failed");
  await expect(notice).toContainText("Sleep study failed", { timeout: 20_000 });
  await expect(notice).toContainText("broke for too long");
  // It stays until dismissed, past the time ordinary notices fade.
  await page.waitForTimeout(8_000);
  await expect(notice).toBeVisible();
  await notice.getByRole("button", { name: "Dismiss" }).click();
  await expect(notice).toBeHidden();
});

/** Sleep study running, moments before a complication halfway: 3 orbits more, for $2M more. */
function complicated(): Station {
  const base = createCampaign(7);
  const c = base.campaign as NonNullable<typeof base.campaign>;
  const contract = {
    ...contractById("sleep-study"),
    complication: { kind: "extension" as const, at: 0.5, text: "Keep the crew aboard 3 orbits longer, for more pay.", orbits: 3, reward: { money: 2, publicInterest: 0 } },
  };
  const offered = { ...base, campaign: { ...c, board: [{ offerId: 70, contract }] } };
  return advance(play(offered, { type: "accept-contract", offerId: 70 }), 3 * TICKS_PER_ORBIT - 200);
}

test("in a campaign, a complication's notice pauses for the choice, and taking it changes the terms", async ({ page }) => {
  await load(page, complicated(), "complicated.json");
  await page.locator('[data-speed="3"]').click();
  const notice = page.locator(".notice.outcome.complication");
  await expect(notice).toContainText("Sleep study: Keep the crew aboard 3 orbits longer, for more pay. (+$2.0M)", { timeout: 20_000 });
  // It waits for an answer, and the game pauses for it.
  await expect(page.locator('[data-speed="0"]')).toHaveAttribute("aria-pressed", "true");
  await notice.getByRole("button", { name: "Take new terms" }).click();
  await expect(notice).toBeHidden();
  const contracts = await win(page, "contracts");
  await expect(contracts.locator(".running .contract-bar")).toHaveAttribute("title", /of its 9 orbits used/);
  await expect(contracts.locator(".running")).toContainText("pays $6.0M");
});

/** Two contracts running, each moments before a complication halfway through its length (3 orbits in). */
function twoComplicated(): Station {
  const base = createCampaign(7);
  const c = base.campaign as NonNullable<typeof base.campaign>;
  const complication = (at: number) => ({ kind: "extension" as const, at, text: "Run it a little longer, for more pay.", orbits: 2, reward: { money: 1, publicInterest: 0 } });
  const first = { ...contractById("sleep-study"), complication: complication(0.5) };
  const second = { ...contractById("thermal-soak"), complication: complication(3 / 8) };
  const offered = { ...base, campaign: { ...c, board: [{ offerId: 71, contract: first }, { offerId: 72, contract: second }] } };
  const both = play(play(offered, { type: "accept-contract", offerId: 71 }), { type: "accept-contract", offerId: 72 });
  return advance(both, 3 * TICKS_PER_ORBIT - 200);
}
const pressed = (page: Page, speed: number) => expect(page.locator(`[data-speed="${speed}"]`)).toHaveAttribute("aria-pressed", "true");

test("in a campaign, answering a complication from the contracts window resumes play, and closes its notice", async ({ page }) => {
  await load(page, complicated(), "complicated.json");
  await page.locator('[data-speed="3"]').click();
  const notice = page.locator(".notice.outcome.complication");
  await expect(notice).toBeVisible({ timeout: 20_000 });
  await pressed(page, 0);
  const contracts = await win(page, "contracts");
  await contracts.locator(".running", { hasText: "Sleep study" }).getByRole("button", { name: "Carry on" }).click();
  await pressed(page, 3);
  await expect(notice).toBeHidden();
});

test("in a campaign, dismissing a complication's notice puts it off and resumes play", async ({ page }) => {
  await load(page, complicated(), "complicated.json");
  await page.locator('[data-speed="3"]').click();
  const notice = page.locator(".notice.outcome.complication");
  await expect(notice).toBeVisible({ timeout: 20_000 });
  await pressed(page, 0);
  await notice.getByRole("button", { name: "Dismiss" }).click();
  await pressed(page, 3);
  // Still waiting in the contracts window.
  await expect((await win(page, "contracts")).locator(".running .complication")).toContainText("3 orbits longer");
});

test("in a campaign, with two complications waiting, answering one stays paused until the other is answered", async ({ page }) => {
  await load(page, twoComplicated(), "two.json");
  await page.locator('[data-speed="3"]').click();
  const notices = page.locator(".notice.outcome.complication");
  await expect(notices).toHaveCount(2, { timeout: 20_000 });
  await pressed(page, 0);
  await notices.first().getByRole("button", { name: "Take new terms" }).click();
  await expect(notices).toHaveCount(1);
  await page.waitForTimeout(500);
  await pressed(page, 0);
  await notices.first().getByRole("button", { name: "Carry on" }).click();
  await pressed(page, 3);
});

test("in a campaign, a complication can be refused from the contracts window, carrying on as agreed", async ({ page }) => {
  await load(page, complicated(), "complicated.json");
  await page.locator('[data-speed="3"]').click();
  const notice = page.locator(".notice.outcome.complication");
  await expect(notice).toBeVisible({ timeout: 20_000 });
  // Dismissed, it still waits in the contracts window.
  await notice.getByRole("button", { name: "Dismiss" }).click();
  const contracts = await win(page, "contracts");
  const running = contracts.locator(".running", { hasText: "Sleep study" });
  await expect(running.locator(".complication")).toContainText("3 orbits longer");
  await running.getByRole("button", { name: "Carry on" }).click();
  await expect(running.locator(".complication")).toHaveCount(0);
  await expect(running.locator(".contract-bar")).toHaveAttribute("title", /of its 6 orbits used/);
  await expect(running).toContainText("pays $4.0M");
});

/** A light cargo launch moments from arriving. */
function cargoSoon(): Station {
  const arrives = (LAUNCH_WINDOW_ORBITS + LAUNCH_TRANSIT_ORBITS) * TICKS_PER_ORBIT;
  const ordered = play(createCampaign(7), {
    type: "order-launch",
    vehicle: "light-cargo",
    window: LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT,
    manifest: { equipment: {}, food: 30, water: 0 },
  });
  return advance(ordered, arrives - 30);
}

test("in a campaign, a decision pop-up pauses the game, and the earlier speed returns after the choice", async ({ page }) => {
  await load(page, cargoSoon(), "soon.json");
  await page.locator('[data-speed="3"]').click();
  const popup = page.getByRole("dialog", { name: "Dock the cargo ship" });
  await expect(popup).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[data-speed="0"]')).toHaveAttribute("aria-pressed", "true");
  await popup.getByRole("button", { name: "Docking hub · east docking port" }).click();
  await expect(page.locator('[data-speed="3"]')).toHaveAttribute("aria-pressed", "true");
});

test("in a campaign, with Pause for decisions off, a decision pop-up leaves the game running", async ({ page }) => {
  await load(page, cargoSoon(), "soon.json");
  await page.locator("#pause-decisions").uncheck();
  await page.locator('[data-speed="3"]').click();
  await expect(page.getByRole("dialog", { name: "Dock the cargo ship" })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[data-speed="3"]')).toHaveAttribute("aria-pressed", "true");
});

// Part readout, the Power gauge, and progress fills (#67, #68, #69).

/** Moves the pointer to an offset (in pixels) from the centre of grid cell (x, y) at the starting camera. */
async function pointAt(page: Page, x: number, y: number, dx = 0, dy = 0): Promise<void> {
  const point = await screenPoint(page, x, y, dx, dy);
  await page.mouse.move(point.x, point.y);
}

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

test("in a campaign, the Power chip is the batteries' gauge: filled to the charge, coloured by the shedding floors", async ({ page }) => {
  const base = createCampaign(7);
  await load(page, { ...base, batteries: { "1:0": 4 } }, "charged.json");
  await page.locator('[data-speed="0"]').click();
  await page.mouse.move(5, 450);
  const chip = page.locator('[data-system="power"]');
  await expect(chip).toHaveClass(/gauge/);
  await expect(chip.locator(".floor")).toHaveCount(3);
  await expect(chip.locator(".chip-value")).toHaveClass(/good/);

  // Pixels near the chip's bottom edge: filled to the left of the charge (80%), empty to the right.
  const box = await chip.boundingBox();
  if (!box) throw new Error("no chip");
  const sample = async (share: number) => {
    const png = PNG.sync.read(await page.screenshot({ clip: { x: Math.floor(box.x + box.width * share), y: Math.floor(box.y + box.height - 4), width: 1, height: 1 } }));
    return [png.data[0] ?? 0, png.data[1] ?? 0, png.data[2] ?? 0] as const;
  };
  const filled = await sample(0.7);
  const empty = await sample(0.9);
  expect(filled[2] - empty[2], `filled ${filled} empty ${empty}`).toBeGreaterThan(15);

  // Low: yellow below the first floor (50%), red below the last (15%).
  const reload = async (station: Station, name: string) => {
    // The same campaign again: its briefing has been read, so none shows.
    await page.locator("#import-file").setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(saveStation(station)) });
    await page.locator('[data-speed="0"]').click();
  };
  await reload({ ...base, batteries: { "1:0": 1.5 } }, "low.json");
  await expect(chip.locator(".chip-value")).toHaveClass(/warn/);
  await reload({ ...base, batteries: { "1:0": 0.3 } }, "flat.json");
  await expect(chip.locator(".chip-value")).toHaveClass(/bad/);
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

// Contracts generated from templates (#76).

test("in a campaign, a generated offer reads properly and can be accepted", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  // The first board: the starter, and generated offers beside it.
  const contracts = await win(page, "contracts");
  const generated = contracts.locator(".offer:not(.teaser)", { hasNotText: "Sleep study" }).first();
  await expect(generated).toBeVisible();
  const text = (await generated.textContent()) ?? "";
  // A title and sponsor, a one-sentence brief ending in a full stop, and its terms.
  expect(text).toMatch(/\d+ orbits · ((pays \$\d+(\.\d)?M|choose a reward) · fee \$\d+(\.\d)?M|research)/);
  expect(text).not.toMatch(/[{}]/);
  const title = (await generated.locator("strong").textContent()) ?? "";
  // Accept, or its first reward if it offers a choice.
  await generated.locator("button[data-accept]").first().click();
  await expect(contracts.locator(".running", { hasText: title })).toBeVisible();
});
