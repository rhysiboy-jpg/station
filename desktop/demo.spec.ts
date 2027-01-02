// The finished demo, and the full game after it on the same computer (#414): part of `npm run desktop:check`. It needs
// both: `npm run build:demo`, then `npm run desktop:build -- demo` (`-- linux demo` for Linux).
import { expect, test } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { chownSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { closeBriefing } from "../e2e/helpers";
import { title } from "../e2e/screens";
import { CHAPTERS, createCampaign, DEMO_CHAPTERS, saveStation } from "../src/sim";
import { ended, finished, made, pageOf, shut } from "./finished";

const PORT = 9397;
const IN = "dist-desktop-demo";
// CI makes the demo every time, so there it's never left out.
test.skip(!process.env.CI && !made(IN), "There's no demo here to check.");

const running = new Set<ChildProcess>();
test.afterEach(() => running.forEach((child) => child.kill()));

test("the full game carries on from where the demo ended", async () => {
  const [demo, full] = [finished(IN, "Earthstar Demo"), finished("dist-desktop", "Earthstar")];
  const kept = join(demo.out, "check");
  const saves = join(kept, "saves");
  rmSync(kept, { recursive: true, force: true });
  mkdirSync(saves, { recursive: true });
  // The demo's last chapter with everything in it done: the next tick finishes it.
  const start = createCampaign(7);
  const station = { ...start, mission: { ...start.mission, name: "Handed On" }, campaign: { ...start.campaign!, chapter: DEMO_CHAPTERS, milestonesMet: CHAPTERS[DEMO_CHAPTERS - 1]!.milestones.map((_, i) => i) } };
  const save = join(saves, "game.demo.json");
  writeFileSync(save, saveStation(station));
  // Chromium won't run its sandbox as root, which containers are.
  const asRoot = process.getuid?.() === 0;
  if (asRoot) for (const path of [kept, saves, save]) chownSync(path, 65534, 65534);

  const play = async (program: string) => {
    const child = spawn(program, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${kept}`, "--enable-unsafe-swiftshader"], {
      stdio: "ignore",
      ...(asRoot ? { uid: 65534, gid: 65534, env: { ...process.env, HOME: kept } } : {}),
    });
    running.add(child);
    child.on("exit", () => running.delete(child));
    const { browser, page } = await pageOf(PORT);
    await title(page).getByRole("button", { name: /^Continue/ }).click({ timeout: 60_000 });
    const close = async () => {
      shut(child);
      expect(await ended(child, 20_000)).toBe(true);
      await browser.close().catch(() => undefined);
    };
    return { page, close };
  };

  await test.step("the demo ends with chapter 2", async () => {
    const { page, close } = await play(demo.program);
    await expect(page).toHaveTitle("Earthstar Demo");
    await closeBriefing(page);
    await expect(page.getByRole("dialog", { name: "That's the end of the demo" })).toBeVisible();
    await close();
    expect(readFileSync(join(kept, "logs", "log.txt"), "utf8")).toMatch(/Started\. Earthstar \S+ \([0-9a-f]{7}, demo\), /);
  });

  await test.step("the full game goes on with chapter 3", async () => {
    const { page, close } = await play(full.program);
    const briefing = page.getByRole("dialog", { name: `Chapter ${DEMO_CHAPTERS + 1}: ${CHAPTERS[DEMO_CHAPTERS]!.title}` });
    await expect(briefing).toBeVisible();
    await expect(page.locator("#mission")).toContainText("Handed On");
    await closeBriefing(page);
    // Chapter 3's first question, asked as it is in a game that never stopped. Time waits for the answer.
    await page.getByRole("dialog", { name: "Which side faces forward?" }).locator('[data-attitude="east"]').click();
    const tick = async () => Number(await page.locator("#view").getAttribute("data-tick"));
    const from = await tick();
    await expect.poll(tick).toBeGreaterThan(from);
    await close();
  });
});
