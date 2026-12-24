// Campaign contracts: the board, accepting, progress, outcomes, rewards, complications and standing.
import {
  advance,
  breakthroughContract,
  capabilityOf,
  CONTRACT_TEMPLATES,
  contractById,
  fillBoard,
  generateContract,
  sponsorsFor,
  createCampaign,
  saveStation,
  TICKS_PER_ORBIT,
  type Station,
} from "../src/sim";
import { closeBriefing, expect, load, pressed, test, win } from "./helpers";
import { atContractLimit, complicationSoon, sleepStudyRunning, twoComplicationsSoon, warmHabitatContract } from "./scenarios";

test.use({ start: "start screen" });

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
  await expect(contracts).toContainText("✓ Lab undisturbed");
  await page.locator('[data-speed="10"]').click();
  await expect(contracts).toContainText(/Quality 100%/);
});

test("in a campaign, an experiment card names what's disturbing its lab (#146)", async ({ page }) => {
  // The lab below the life support module, with all 4 crew in it: its crew room is full.
  const base = createCampaign(7);
  const campaign = base.campaign as NonNullable<typeof base.campaign>;
  const lab = {
    id: base.nextModuleId,
    type: "lab" as const,
    position: { x: 1, y: 6 },
    rotation: 0 as const,
    slots: ["lab-rack", "lab-rack", null, null] as (typeof base.modules)[number]["slots"],
    hardpoints: [null, null] as (typeof base.modules)[number]["hardpoints"],
    crew: 4,
  };
  const modules = [...base.modules.map((m) => (m.type === "habitat" ? { ...m, crew: 0 } : m)), lab];
  const ready = { ...base, modules, nextModuleId: lab.id + 1, campaign: { ...campaign, chapter: 2, board: [{ offerId: 50, contract: contractById("cool-flames") }] } };
  await load(page, ready, "crowded.json");
  const contracts = await win(page, "contracts");
  await contracts.locator(".offer", { hasText: "Cool flames" }).getByRole("button", { name: "Accept" }).click();
  await contracts.getByLabel("Rack for Cool flames").selectOption({ index: 1 });
  await expect(contracts.locator(".running li.warn", { hasText: "Disturbed" })).toHaveText("✗ Disturbed: the lab is crowded: 4 of 4 crew");
  await page.locator('[data-speed="10"]').click();
  await expect(contracts).toContainText(/Quality 0%/);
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
  await offer.hover();
  await expect(page.locator("#offer-detail .needs-list")).toContainText("1 docking port free");
  await offer.locator("button[data-accept]").first().click();
  const hold = contracts.locator(".running", { hasText: "Docking trial" }).locator(".hold");
  await expect(hold).toContainText("1 docking port free");
  await expect(hold.locator(".light.good")).toHaveCount(1);
});

// A board the station can meet (#71).

test("in a campaign, in chapter 2 before a lab, research shows as one greyed teaser, and a new offer arrives each orbit", async ({ page }) => {
  test.setTimeout(90_000);
  // A chapter 2 campaign with the chapter's fresh board, which included a teaser.
  let ready: Station | undefined;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const base = createCampaign(seed);
    const chapterTwo = { ...base, campaign: { ...(base.campaign as NonNullable<Station["campaign"]>), chapter: 2 } };
    const two = { ...chapterTwo, campaign: { ...chapterTwo.campaign, ...fillBoard(chapterTwo, "fresh") } };
    if (two.campaign.board.some((o) => o.teaser)) {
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
  // Its Needs verdict names the lab it doesn't have (#124, #144); every offer has one.
  await expect(teaser.locator(".verdict.bad")).toContainText(/✗ \d+ to sort: a lab/);
  await expect(contracts.locator(".offer:not(.teaser) .verdict").first()).toHaveText(/^(✓ Ready|✗ \d+ to sort: .+)$/);

  // Take one offer; within an orbit a new one takes its place.
  const open = contracts.locator(".offer:not(.teaser)");
  const offered = await open.count();
  await open.first().locator("button[data-accept]").first().click();
  await expect(open).toHaveCount(offered - 1);
  await page.locator('[data-speed="10"]').click();
  await expect(open).toHaveCount(offered, { timeout: 30_000 });
});

test("in a campaign, the board holds still while Contracts is open: a withdrawn offer stays, greyed, and a new one joins at the end (#133)", async ({ page }) => {
  test.setTimeout(60_000);
  // A full board of 4, a little before the orbit ends.
  const start = createCampaign(1);
  const base = advance(start, TICKS_PER_ORBIT - (start.tick % TICKS_PER_ORBIT) - 120);
  const c = base.campaign as NonNullable<Station["campaign"]>;
  const board = [0, 1, 2, 3].map((i) => ({ offerId: c.nextOfferId + i, contract: { ...contractById("sleep-study"), id: `study-${i}`, title: `Study ${i}` } }));
  await load(page, { ...base, campaign: { ...c, board, nextOfferId: c.nextOfferId + 4 } }, "full.json");

  const contracts = await win(page, "contracts");
  const offers = contracts.locator(".offer");
  await expect(offers).toHaveCount(4);
  await page.locator('[data-speed="10"]').click();
  // The orbit ends: Study 0, the oldest, is withdrawn but stays where it was; the new offer joins at the end.
  await expect(contracts.locator(".offer.fresh")).toHaveCount(1, { timeout: 30_000 });
  await page.locator('[data-speed="0"]').click();
  await expect(offers).toHaveCount(5);
  await expect(offers.first()).toContainText("Study 0");
  await expect(offers.first()).toHaveClass(/withdrawn/);
  await expect(offers.first()).toContainText("Withdrawn");
  await expect(offers.first().getByRole("button", { name: "Accept" })).toBeDisabled();
  await expect(offers.last()).toContainText("New");

  // Closed and opened again, it shows the board as it is.
  await page.locator("#window-close").click();
  await win(page, "contracts");
  await expect(offers).toHaveCount(4);
  await expect(contracts.locator(".offer.withdrawn, .offer.fresh")).toHaveCount(0);
  await expect(contracts).not.toContainText("Study 0");
});

test("in a campaign, a running contract shows its time used, a light per hold, and a met contract's notice", async ({ page }) => {
  // Sleep study: 6 orbits, nearly all used.
  await load(page, sleepStudyRunning(6 * TICKS_PER_ORBIT - 300), "sleep.json");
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

test("in a campaign, at the contract limit an offer can't be accepted, and the board says why (#123, #143)", async ({ page }) => {
  await load(page, atContractLimit(), "full.json");
  const contracts = await win(page, "contracts");
  const offer = contracts.locator(".offer", { hasText: "Study 3" });
  const accept = offer.getByRole("button", { name: "Accept" });
  await expect(accept).toBeDisabled();
  await expect(accept).toHaveAttribute("title", "3 contracts are running, the most at once. Every 2 crew aboard raise the limit by one. Mission control adds 2.");
  await expect(contracts).toContainText("Running 3 of 3 at most.");
});

test("in a campaign, the Money window breaks each orbit's money down, a payout and funding included (#122)", async ({ page }) => {
  // Sleep study's 6 orbits are over and paid, and the orbit has closed.
  await load(page, sleepStudyRunning(7 * TICKS_PER_ORBIT + 10), "paid.json");
  const money = await win(page, "money");
  await expect(money.locator(".interest-explained")).toContainText("Public interest sets funding: $1.5M an orbit");
  const paid = money.locator("table.ledger", { hasText: "Paid: Sleep study" });
  await expect(paid).toHaveCount(1);
  await expect(paid.locator("tr", { hasText: "Paid: Sleep study" }).locator("td.good")).toHaveText(/^\+\$\d+\.\dM$/);
  await expect(paid.locator("tr", { hasText: /^Funding: \$1\.5M base, \$\d+\.\dM from interest \d+/ })).toHaveCount(1);
  await expect(paid.locator("tr", { hasText: "Crew" }).locator("td.bad")).toHaveText(/^−\$/);
  await expect(paid.locator("tfoot")).toContainText("Net");
  await expect(paid.locator("caption")).toContainText(/Orbit \d+ · [+−±]\d\.\d interest/);
});

test("in a campaign, the Contracts button fills for the contract closest to finishing, lists them on hover, and alerts on a failure (#121)", async ({ page }) => {
  await load(page, sleepStudyRunning(3 * TICKS_PER_ORBIT), "half.json");
  await page.locator('[data-speed="0"]').click();
  const button = page.getByRole("button", { name: "Contracts", exact: true });
  const fill = button.locator(".tool-fill");
  await expect(fill).toBeVisible();
  await expect(fill).toHaveAttribute("style", /width: 50(\.\d)?%/);
  await expect(button.locator(".tool-badge")).toHaveText("1");
  await expect(button.locator(".tool-badge")).not.toHaveClass(/alert/);
  await button.hover();
  const pop = button.locator(".tool-pop");
  await expect(pop).toBeVisible();
  await expect(pop).toContainText("Sleep study");
  await expect(pop).toContainText("3.0 orbits left");
  await expect(pop.locator(".light.good")).toHaveCount(1);

  // Everyone out: the hold breaks, and the badge and fill turn red.
  await page.mouse.move(5, 450);
  await page.locator("#import-file").setInputFiles({ name: "broken.json", mimeType: "application/json", buffer: Buffer.from(saveStation(sleepStudyRunning(3 * TICKS_PER_ORBIT, true))) });
  await page.locator('[data-speed="0"]').click();
  await expect(button.locator(".tool-badge")).toHaveClass(/alert/);
  await expect(fill).toHaveClass(/alert/);
});

test("in a campaign, a met contract's card fades after about 8 seconds, pausing while hovered (#120, #136)", async ({ page }) => {
  await load(page, sleepStudyRunning(6 * TICKS_PER_ORBIT - 300), "sleep.json");
  await page.locator('[data-speed="10"]').click();
  const notice = page.locator(".notice.outcome.met");
  await expect(notice).toBeVisible({ timeout: 15_000 });
  await expect(notice).toHaveAttribute("data-fades", "8000");
  // Five of its eight seconds go by, then hovered, it stays past its time.
  await page.waitForTimeout(5_000);
  await notice.hover();
  await page.waitForTimeout(9_000);
  await expect(notice).toBeVisible();
  // Left alone, it goes with the time it had left, not a fresh 8 seconds.
  await page.mouse.move(5, 450);
  await expect(notice).toBeVisible();
  await expect(notice).toBeHidden({ timeout: 6_000 });
});

test("in a campaign, a failing hold shows its reading now, and hovering it points out the module (#120)", async ({ page }) => {
  await load(page, warmHabitatContract(), "warm.json");
  await page.locator('[data-speed="0"]').click();
  const contracts = await win(page, "contracts");
  const hold = contracts.locator(".hold", { hasText: "The habitat below 22 °C" });
  await expect(hold).toHaveClass(/bad/);
  await expect(hold).toContainText(/now 2\d\.\d °C/);
  await hold.hover();
  const habitat = warmHabitatContract().modules.find((m) => m.type === "habitat")?.id;
  await expect(page.locator("#view")).toHaveAttribute("data-pointed-out", String(habitat));
  await page.mouse.move(5, 450);
  await expect(page.locator("#view")).toHaveAttribute("data-pointed-out", "");
});

test("in a campaign, abandoning a contract shows its outcome notice", async ({ page }) => {
  await load(page, sleepStudyRunning(TICKS_PER_ORBIT), "abandon.json");
  const contracts = await win(page, "contracts");
  await contracts.locator(".running", { hasText: "Sleep study" }).getByRole("button", { name: "Abandon" }).click();
  await expect(page.locator(".notice.outcome.failed")).toContainText("✕ Sleep study abandoned: −$1.0M.");
  await expect(contracts.locator(".running")).toHaveCount(0);
});

test("in a campaign, a broken hold shows red, and a failed contract's notice says why and stays", async ({ page }) => {
  // Everyone out of the station: Sleep study's crew hold breaks.
  await load(page, sleepStudyRunning(TICKS_PER_ORBIT, true), "broken.json");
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

test("in a campaign, a complication's notice pauses for the choice, and taking it changes the terms", async ({ page }) => {
  await load(page, complicationSoon(), "complicated.json");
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

test("in a campaign, answering a complication from the contracts window resumes play, and closes its notice", async ({ page }) => {
  await load(page, complicationSoon(), "complicated.json");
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
  await load(page, complicationSoon(), "complicated.json");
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
  await load(page, twoComplicationsSoon(), "two.json");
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
  await load(page, complicationSoon(), "complicated.json");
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
  // A title and sponsor, what it pays, and a Needs verdict.
  expect(text).toMatch(/pays \$\d+(\.\d)?M|a choice of \d rewards/);
  expect(text).not.toMatch(/[{}]/);
  // Its detail, on hover: a one-sentence brief ending in a full stop, and its terms.
  await generated.hover();
  const detail = page.locator("#offer-detail");
  await expect(detail.locator(".brief")).toHaveText(/^[A-Z][^{}]*\.$/);
  // A retainer (#149) has no end date: its terms say when it's free to end.
  await expect(detail.locator(".terms")).toContainText(/\d+ orbits · fee \$\d+(\.\d)?M if it's missed|No end date · paid each orbit its holds are met/);
  // Its kind of work, tagged: chapter 1 offers Service, Build and the student payload Host.
  await expect(generated.locator(".work")).toHaveText(/^(Service|Build|Host)$/);
  const title = (await generated.locator("strong").textContent()) ?? "";
  // Accept, or its first reward if it offers a choice.
  await generated.locator("button[data-accept]").first().click();
  await expect(contracts.locator(".running", { hasText: title })).toBeVisible();
  await expect(contracts.locator(".running", { hasText: title }).locator(".work")).toHaveText(/^(Service|Build|Host)$/);
});

test("in a campaign, hovering an offer shows its detail beside the window, and a click pins it (#144)", async ({ page }) => {
  await load(page, atContractLimit(), "full.json");
  const contracts = await win(page, "contracts");
  const detail = page.locator("#offer-detail");
  const offer = contracts.locator(".offer", { hasText: "Study 3" });
  await expect(detail).toBeHidden();
  // The face: pay and one Needs verdict, no brief.
  await expect(offer.locator(".pay")).toHaveText("pays $4.0M");
  await expect(offer.locator(".verdict")).toHaveText("✓ Ready");
  await expect(offer).not.toContainText("wearable");

  await offer.hover();
  await expect(detail).toBeVisible();
  await expect(detail.locator("h2")).toHaveText("Study 3");
  await expect(detail.locator(".needs-list")).toContainText("✓ 2 crew");
  await expect(detail.locator(".terms")).toContainText("20 orbits · fee $1.0M if it's missed");
  // Beside the window, not over it.
  const w = await page.locator("#window").boundingBox();
  const d = await detail.boundingBox();
  expect(d && w && d.x >= w.x + w.width).toBe(true);
  // Moving away hides it.
  await page.mouse.move(1300, 450);
  await expect(detail).toBeHidden();

  // A click pins it: it stays when the pointer leaves, until its ✕.
  await offer.locator("strong").click();
  await page.mouse.move(1300, 450);
  await expect(detail).toBeVisible();
  await expect(offer).toHaveAttribute("aria-expanded", "true");
  await detail.getByRole("button", { name: "Close" }).click();
  await expect(detail).toBeHidden();
});

test.describe("on a touchscreen", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 1024, height: 768 } });

  test("a tap opens an offer's detail, and Accept inside it takes the offer (#144)", async ({ page }) => {
    await load(page, sleepStudyRunning(0, false), "touch.json");
    const contracts = await win(page, "contracts");
    const offer = contracts.locator(".offer:not(.teaser)").first();
    const title = (await offer.locator("strong").textContent()) ?? "";
    // Nothing is hover-only: Accept isn't on the face.
    await expect(offer.locator("button[data-accept]").first()).toBeHidden();
    await offer.locator("strong").tap();
    const detail = page.locator("#offer-detail");
    await expect(detail).toBeVisible();
    await expect(detail.locator("h2")).toHaveText(title);
    await detail.locator("button[data-accept]").first().tap();
    await expect(detail).toBeHidden();
    await expect(contracts.locator(".running", { hasText: title })).toBeVisible();
  });
});

test("in a campaign, the Sponsors tab lists each sponsor met, with its tier, standing, leaning and what each tier needs (#145)", async ({ page }) => {
  await load(page, sleepStudyRunning(0), "sponsors.json");
  const contracts = await win(page, "contracts");
  await contracts.getByRole("tab", { name: "Sponsors" }).click();
  const halden = contracts.locator(".sponsor", { hasText: "Halden Biomedical" });
  await expect(halden).toContainText("Local");
  await expect(halden.locator(".standing")).toHaveText("new");
  await expect(halden).toContainText("Meet one more of their contracts to be trusted");
  await expect(halden).toContainText("Offers mostly service work · rewards no lapses");
  await expect(contracts.locator(".tiers-note")).toContainText("National ones from public interest 40");
  // Back to the contracts.
  await contracts.getByRole("tab", { name: "Contracts" }).click();
  await expect(contracts.locator(".running", { hasText: "Sleep study" })).toBeVisible();
});

test("in a campaign, a Host offer for visitors shows their stay, and the payback of the beds it needs (#147)", async ({ page }) => {
  const base = createCampaign(7);
  const c = base.campaign as NonNullable<typeof base.campaign>;
  const contract = {
    ...contractById("sleep-study"),
    id: "hosting",
    title: "Visiting scientists",
    work: "host" as const,
    holds: [{ kind: "housed" as const }],
    host: { kind: "visitors" as const, visitors: 4, stay: 3 },
    orbits: 9,
    reward: { money: 10, publicInterest: 0 },
  };
  await load(page, { ...base, campaign: { ...c, board: [{ offerId: 91, contract }] } }, "hosting.json");
  const contracts = await win(page, "contracts");
  const offer = contracts.locator(".offer", { hasText: "Visiting scientists" });
  await expect(offer.locator(".work")).toHaveText("Host");
  await offer.hover();
  const detail = page.locator("#offer-detail");
  await expect(detail.locator(".host")).toContainText("4 visitors, in their own spacecraft: launched free at the next window, staying 3 orbits once docked.");
  await expect(detail.locator(".needs-list")).toContainText("✗ 4 spare beds for the visitors");
  await expect(detail.locator(".payback")).toHaveText("a habitat: $200.0M · pays back in 20 visits");
  // Accepted, its card says when the visitors arrive.
  await offer.locator("button[data-accept]").first().click();
  await expect(contracts.locator(".running", { hasText: "Visiting scientists" })).toContainText(/The visitors arrive in \d\.\d orbits/);
});

test("from chapter 5 an offer card shows its sponsor's bloc and what meeting it costs with the rival bloc (#173)", async ({ page }) => {
  const base = createCampaign(1);
  const c = base.campaign as NonNullable<typeof base.campaign>;
  // In chapter 5, roles already chosen, with a National story sponsor's offer on the board.
  const ready = { ...base, campaign: { ...c, chapter: 5, roles: { scientists: 0, chosen: true }, board: [{ offerId: 60, contract: contractById("bone-cells") }] } };
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await page.locator("#import-file").setInputFiles({ name: "blocs.json", mimeType: "application/json", buffer: Buffer.from(saveStation(ready)) });
  await closeBriefing(page);
  const contracts = await win(page, "contracts");
  const offer = contracts.locator(".offer").first();
  await expect(offer.locator(".bloc")).toHaveText(/^(Aster Accord|Talon Compact)$/);
  await expect(offer.locator(".rivalry")).toHaveText(/^Meeting it costs half a Standing level with each sponsor of the (Aster Accord|Talon Compact)\.$/);
});

test("from chapter 5 a Breakthrough programme's Long run counts down on its card, and the other bloc's programme waits (#174)", async ({ page }) => {
  // The lab below the life support module with two racks and both crew, in chapter 5, the Aster Accord's Long run offered.
  const base = createCampaign(1);
  const c = base.campaign as NonNullable<typeof base.campaign>;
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
  const board = [
    { offerId: 70, contract: breakthroughContract(1, "aster", 2) },
    { offerId: 71, contract: breakthroughContract(1, "talon", 0) },
  ];
  const ready = {
    ...base,
    modules,
    nextModuleId: lab.id + 1,
    campaign: { ...c, chapter: 5, roles: { scientists: 0, chosen: true }, board, breakthrough: { rest: {}, delivered: [], running: { bloc: "aster" as const, step: 2 } } },
  };
  await load(page, ready, "longrun.json");
  const contracts = await win(page, "contracts");
  const title = breakthroughContract(1, "aster", 2).title;
  await contracts.locator(".offer", { hasText: title }).getByRole("button", { name: "Accept" }).click();
  await expect(contracts.locator(".running", { hasText: title })).toContainText("The Long run: 16.0 orbits of rack time left · it can't be paused or moved once started");
  await expect(contracts.locator(".offer", { hasText: breakthroughContract(1, "talon", 0).title }).getByRole("button", { name: "Accept" })).toBeDisabled();
});

test("at chapter 5's Breakthrough step the guide opens Contracts onto the programmes, pinned to the top and highlighted (#191)", async ({ page }) => {
  // Chapter 5, roles chosen: the guide's step is choosing a programme, and the programmes sit at the end of a full board.
  const base = createCampaign(1);
  const c = base.campaign as NonNullable<typeof base.campaign>;
  const ordinary = (["sleep-study", "thermal-soak", "relay-test", "furnace-time", "long-stay"] as const).map((id, i) => ({ offerId: 80 + i, contract: contractById(id) }));
  const programmes = [breakthroughContract(1, "aster", 0), breakthroughContract(1, "talon", 0)];
  const board = [...ordinary, ...programmes.map((contract, i) => ({ offerId: 90 + i, contract }))];
  await load(page, { ...base, campaign: { ...c, chapter: 5, roles: { scientists: 0, chosen: true }, board } }, "programmes.json");
  const guide = page.getByRole("region", { name: "Chapter guide" });
  await expect(guide.locator(".tour-title")).toHaveText("Choose a programme");
  await guide.getByRole("button", { name: "Open Contracts" }).click();
  const offers = page.locator("#contracts .offer");
  await expect(offers.nth(0)).toContainText(programmes[0]!.title);
  await expect(offers.nth(1)).toContainText(programmes[1]!.title);
  await expect(page.locator("#contracts .offer.guided")).toHaveCount(2);
  await expect(offers.nth(0)).toBeInViewport();
  // The rest keep the board's order, unmarked.
  await expect(offers.nth(2)).toContainText(ordinary[0]!.contract.title);
  // Skipping the guide puts the board back as it was.
  await guide.getByRole("button", { name: "Skip guide" }).click();
  await expect(page.locator("#contracts .offer.guided")).toHaveCount(0);
});

test("Standing words and Bloc tags share one style, a ready offer's verdict keeps its colour, and quiet text keeps 4.5:1 contrast (#197)", async ({ page }) => {
  const base = createCampaign(1);
  const c = base.campaign as NonNullable<typeof base.campaign>;
  await load(page, { ...base, campaign: { ...c, chapter: 5, roles: { scientists: 0, chosen: true }, board: [{ offerId: 60, contract: contractById("bone-cells") }] } }, "tags.json");
  const offer = (await win(page, "contracts")).locator(".offer").first();
  const look = (el: Element) => {
    const s = getComputedStyle(el);
    return [s.textTransform, s.fontSize, s.borderTopStyle, s.borderTopWidth, s.borderRadius, s.paddingLeft].join(" ");
  };
  expect(await offer.locator(".standing").evaluate(look)).toBe(await offer.locator(".bloc").evaluate(look));
  // A small line's state colour isn't lost to the quiet default.
  // Its verdict is green (ready) or red (not yet): never the quiet default.
  const verdict = await offer.locator(".verdict").evaluate((el) => [el.classList.contains("good") ? "good" : "bad", getComputedStyle(el).color]);
  expect(verdict[1]).toBe(verdict[0] === "good" ? "rgb(139, 224, 139)" : "rgb(255, 77, 94)");
  // Muted text on the panel's navy: at least 4.5:1.
  const ratio = await page.evaluate(() => {
    const css = getComputedStyle(document.documentElement);
    const lum = (hex: string) => {
      const c = [1, 3, 5].map((i) => parseInt(hex.trim().slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
      return 0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);
    };
    const [a, b] = [lum(css.getPropertyValue("--muted")), lum(css.getPropertyValue("--bg"))].sort((x, y) => y - x);
    return ((a ?? 0) + 0.05) / ((b ?? 0) + 0.05);
  });
  expect(ratio).toBeGreaterThanOrEqual(4.5);
});

test("a contract's title from a save shows as text, quotes and ampersands too, in every attribute (#226)", async ({ page }) => {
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
  const title = 'Cool " data-pwned="1 flames & co';
  const contract = { ...contractById("cool-flames"), title };
  const modules = [...base.modules.map((m) => (m.type === "habitat" ? { ...m, crew: 0 } : m)), lab];
  const ready = { ...base, modules, nextModuleId: lab.id + 1, campaign: { ...campaign, chapter: 2, board: [{ offerId: 50, contract }] } };
  await load(page, ready, "quotes.json");
  const contracts = await win(page, "contracts");
  await expect(contracts.locator(".offer", { hasText: title })).toBeVisible();
  await contracts.locator(".offer", { hasText: title }).getByRole("button", { name: "Accept" }).click();
  await expect(contracts.getByLabel(`Rack for ${title}`)).toBeVisible();
  await expect(contracts.locator(".running")).toContainText(title);
  expect(await page.locator("[data-pwned]").count()).toBe(0);
});
