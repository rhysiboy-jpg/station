// Campaign docking: arrivals, docking ports, cargo ships, crew spacecraft and rotations, and decisions that pause.
import {
  advance,
  applyCommand,
  contractById,
  createCampaign,
  DOCKING_TICKS,
  dockingSpots,
  LAUNCH_TRANSIT_ORBITS,
  LAUNCH_WINDOW_ORBITS,
  saveStation,
  TICKS_PER_ORBIT,
  type Station,
} from "../src/sim";
import { clickCell, closeBriefing, expect, load, menu, test, win } from "./helpers";
import { cargoArrivingIn, cargoArrivingSoon, newCrewDocked, play, scrubbedIn } from "./scenarios";

test.use({ start: "start screen" });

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

test("in a campaign, a crew spacecraft's pop-up offers only the free docking ports, and docks it", async ({ page }) => {
  // A crew spacecraft waiting in the dock queue, as if its launch had arrived.
  const base = createCampaign(7);
  const campaign = base.campaign as NonNullable<typeof base.campaign>;
  const waiting = { ...base, campaign: { ...campaign, arrivals: [{ id: 1, module: "crew-vehicle" as const, crew: 1 }], nextArrivalId: 2 } };
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name: "arrival.json", mimeType: "application/json", buffer: Buffer.from(saveStation(waiting)) });
  await closeBriefing(page);

  // Dock… in Launches opens the pop-up: the one free docking port, and no module ports.
  await (await win(page, "launches")).getByRole("button", { name: "Dock…" }).click();
  const popup = page.getByRole("dialog", { name: "Dock the new crew's escape vehicle" });
  await expect(popup).toContainText("1 new crew");
  await expect(popup.locator("[data-spot]")).toHaveCount(1);
  await popup.getByRole("button", { name: "Docking hub · east docking port" }).click();
  await expect(page.locator("#message")).toContainText("escape vehicle is docking");
});

test("in a campaign, new crew's pop-up: keep the old escape vehicle", async ({ page }) => {
  await load(page, newCrewDocked(), "crew.json");
  const popup = page.getByRole("dialog", { name: "New crew aboard" });
  await expect(popup).toBeVisible();
  await expect(popup).toContainText("8 escape seats for 4 crew");
  await popup.getByRole("button", { name: /^Keep it/ }).click();
  await expect(popup).toBeHidden();
  await expect(page.locator("#message")).toContainText("Both escape vehicles stay docked");
  await expect(page.locator("#seats")).toHaveText("8 (crew cap 4)");
});

test("in a campaign, new crew's pop-up: Later, then send the old escape vehicle home from Launches", async ({ page }) => {
  await load(page, newCrewDocked(), "crew.json");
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
  const kept = play(newCrewDocked(), { type: "decide-crew", decisionId: newCrewDocked().campaign?.decisions[0]?.id ?? 0, sendHome: null });
  const c = kept.campaign as NonNullable<Station["campaign"]>;
  const full = { ...kept, campaign: { ...c, arrivals: [{ id: 50, module: "cargo-ship" as const, cargo: { food: 20, water: 0, equipment: {} } }], nextArrivalId: 51 } };
  await load(page, full, "full.json");

  await (await win(page, "launches")).getByRole("button", { name: "Dock…" }).click();
  const popup = page.getByRole("dialog", { name: "Dock the cargo ship" });
  await expect(popup).toContainText("No docking port is free");
  await popup.getByRole("button", { name: "Later" }).click();

  const planner = (await win(page, "launches")).locator("#planner");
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
  // Closing the briefing keeps the pause it began from (#224): play on.
  await page.locator('[data-speed="1"]').click();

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
  const planner = (await win(page, "launches")).locator("#planner");
  await planner.getByRole("button", { name: "More: Crew" }).click();
  await expect(planner.locator("#planner-vehicle")).toContainText(/^Crew vehicle: carries \d crew\.$/);
  await expect(planner.getByRole("checkbox", { name: /Crew rotation/ })).toHaveCount(0);
  await planner.getByRole("button", { name: "Clear" }).click();

  // A rotation launch moments from arriving.
  const base = createCampaign(7);
  const window = LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT;
  const ordered = play(base, { type: "order-launch", vehicle: "crew-carrier", window, manifest: { equipment: {}, food: 0, water: 0, crew: 2, rotation: true } });
  await page.locator("#import-file").setInputFiles({ name: "rotation.json", mimeType: "application/json", buffer: Buffer.from(saveStation(advance(ordered, window + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT - 20))) });
  await closeBriefing(page);
  await page.locator('[data-speed="1"]').click();
  const dock = page.getByRole("dialog", { name: "Dock the new crew's escape vehicle" });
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

test("in a campaign, a decision pop-up pauses the game, and the earlier speed returns after the choice", async ({ page }) => {
  await load(page, cargoArrivingSoon(), "soon.json");
  await page.locator('[data-speed="3"]').click();
  const popup = page.getByRole("dialog", { name: "Dock the cargo ship" });
  await expect(popup).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[data-speed="0"]')).toHaveAttribute("aria-pressed", "true");
  await popup.getByRole("button", { name: "Docking hub · east docking port" }).click();
  await expect(page.locator('[data-speed="3"]')).toHaveAttribute("aria-pressed", "true");
});

test("in a campaign, with Pause for decisions off, a decision pop-up leaves the game running", async ({ page }) => {
  await load(page, cargoArrivingSoon(), "soon.json");
  await (await menu(page)).locator("#pause-decisions").uncheck();
  await page.locator('[data-speed="3"]').click();
  await expect(page.getByRole("dialog", { name: "Dock the cargo ship" })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[data-speed="3"]')).toHaveAttribute("aria-pressed", "true");
});

test("Skip to next (#205): from a quiet station it runs ahead to the next arrival, then back to the speed it was at", async ({ page }) => {
  // The cargo ship is 900 ticks out: a minute and a half at 1×.
  await load(page, cargoArrivingIn(900), "skip.json");
  await (await menu(page)).locator("#pause-decisions").uncheck();
  await page.locator('[data-speed="1"]').click();
  await page.keyboard.press("n");
  await expect(page.locator("#skip-next")).toHaveAttribute("aria-pressed", "true");
  // It stops on the tick it arrives (in chapter 1, that meets a Milestone too): at 1× this would take 90 s.
  await expect(page.locator("#message")).toContainText("Skipped to orbit", { timeout: 10_000 });
  await expect(page.getByRole("dialog", { name: "Dock the cargo ship" })).toBeVisible();
  await expect(page.locator("#skip-next")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator('[data-speed="1"]')).toHaveAttribute("aria-pressed", "true");
});

test("Skip to next (#205) won't start while a Decision waits", async ({ page }) => {
  await load(page, cargoArrivingSoon(), "soon.json");
  await page.locator('[data-speed="1"]').click();
  await expect(page.getByRole("dialog", { name: "Dock the cargo ship" })).toBeVisible({ timeout: 15_000 });
  await page.locator("#skip-next").click();
  await expect(page.locator("#message")).toContainText("Can't skip ahead: A Decision is waiting.");
  await expect(page.locator("#skip-next")).toHaveAttribute("aria-pressed", "false");
});

// The planner and docking ports see the Escalation, every arrival, and both payloads (#223).

test("in a campaign, the planner never picks a vehicle the Escalation grounds, and says so", async ({ page }) => {
  const base = createCampaign(7);
  const escalating = { ...base, campaign: { ...(base.campaign as NonNullable<Station["campaign"]>), escalation: { bloc: "aster" as const, at: 0, length: 100_000, began: true } } };
  await load(page, escalating, "escalating.json");
  const planner = (await win(page, "launches")).locator("#planner");
  // Seven lab racks: 3,500 kg, too heavy for the light cargo vehicle; the medium one is grounded.
  for (let i = 0; i < 7; i++) await planner.getByRole("button", { name: "More: Lab rack" }).click();
  await expect(planner.locator("#planner-vehicle")).toHaveText("Module carrier: the medium cargo vehicle is grounded by the Escalation.");
});

test("in a campaign, changing a launch ends once it has lifted off", async ({ page }) => {
  const window = LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT;
  const ordered = play(createCampaign(7), { type: "order-launch", vehicle: "light-cargo", window, manifest: { equipment: { battery: 1 }, food: 0, water: 0 } });
  await load(page, advance(ordered, window - 30), "lifting.json");
  const launches = await win(page, "launches");
  await launches.getByRole("button", { name: "Change" }).click();
  await expect(launches.locator("#planner-title")).toHaveText("Change a launch");
  await page.locator('[data-speed="1"]').click();
  await expect(launches.locator("#planner-title")).toHaveText("Plan a launch", { timeout: 15_000 });
  await expect(launches.locator("#planner")).toContainText("That launch has lifted off: there's nothing left to change.");
});

test("in a campaign, the planner counts a Host contract's visitors or payload on their way against the docking ports", async ({ page }) => {
  // The payload of a Host contract accepted at the start arrives with a launch ordered for the same window.
  const base = createCampaign(7);
  const c = base.campaign as NonNullable<Station["campaign"]>;
  const host = contractById("beam-test");
  const offered = { ...base, campaign: { ...c, board: [{ offerId: 9, contract: host }] } };
  await load(page, play(offered, { type: "accept-contract", offerId: 9 }), "hosting.json");
  const planner = (await win(page, "launches")).locator("#planner");
  await planner.getByRole("button", { name: "More: Food" }).click();
  await expect(planner.locator("#planner-ports")).toHaveText("0");
});

test("in a campaign, a large payload is docked as a payload, not a cargo ship", async ({ page }) => {
  const base = createCampaign(7);
  const waiting = { ...base, campaign: { ...(base.campaign as NonNullable<Station["campaign"]>), arrivals: [{ id: 1, module: "large-payload" as const, hostFor: 5 }], nextArrivalId: 2 } };
  await load(page, waiting, "payload.json");
  await (await win(page, "launches")).getByRole("button", { name: "Dock…" }).click();
  await expect(page.getByRole("dialog", { name: "Dock the payload" })).toContainText("A sponsor's payload is waiting in orbit");
});

test("pop-ups take one place in turn: a crew Decision and a waiting cargo ship never stack (#225)", async ({ page }) => {
  const crew = newCrewDocked();
  const c = crew.campaign as NonNullable<Station["campaign"]>;
  const both = { ...crew, campaign: { ...c, arrivals: [...c.arrivals, { id: 90, module: "cargo-ship" as const }], nextArrivalId: 91 } };
  await load(page, both, "both.json");
  const crewPopup = page.getByRole("dialog", { name: "New crew aboard" });
  const dockPopup = page.getByRole("dialog", { name: "Dock the cargo ship" });
  await expect(crewPopup.or(dockPopup)).toBeVisible();
  // Only one shows; answering it brings the other.
  await page.waitForTimeout(500);
  const open = (await crewPopup.isVisible()) ? crewPopup : dockPopup;
  const other = open === crewPopup ? dockPopup : crewPopup;
  await expect(other).toBeHidden();
  if (open === crewPopup) await crewPopup.getByRole("button", { name: /^Keep it/ }).click();
  else await dockPopup.getByRole("button", { name: "Later" }).click();
  await expect(open).toBeHidden();
  await expect(other).toBeVisible();
});

test("a spacecraft arriving while a build tool is in hand waits until it's put down (#225)", async ({ page }) => {
  const soon = cargoArrivingIn(10);
  const c = soon.campaign as NonNullable<Station["campaign"]>;
  await load(page, { ...soon, campaign: { ...c, cargo: { ...c.cargo, equipment: { battery: 1 } } } }, "soon.json");
  // With a battery to install in hand, the ship arrives.
  await (await win(page, "cargo")).getByRole("button", { name: "Install" }).click();
  await expect(page.locator("#message")).toContainText("Click a module with a free slot");
  await page.locator('[data-speed="1"]').click();
  await page.waitForTimeout(2500);
  const dockPopup = page.getByRole("dialog", { name: "Dock the cargo ship" });
  await expect(dockPopup).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(dockPopup).toBeVisible();
});

test("a scrubbed launch is held to the next window, with the reason in the news and a mark in Launches (#234)", async ({ page }) => {
  await load(page, scrubbedIn(20), "scrub.json");
  const launches = await win(page, "launches");
  await expect(launches).toContainText(`lifts off orbit ${LAUNCH_WINDOW_ORBITS + 1}`);
  await expect(launches).not.toContainText("scrubbed once");
  // The planner says launches can slip.
  await expect(page.locator("#planner-scrubs")).toHaveText("Weather or a fault can hold a launch to the next window.");
  await page.locator('[data-speed="1"]').click();
  await expect(page.locator("#ticker-text")).toContainText("Launch scrubbed", { timeout: 20_000 });
  await expect(launches).toContainText(`lifts off orbit ${2 * LAUNCH_WINDOW_ORBITS + 1} · scrubbed once`);
});
