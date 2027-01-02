// The finished desktop programs, for the checks that play them: where each is, how to get at its page, and how it closes.
import { chromium, expect, type Browser, type Page } from "@playwright/test";
import { spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");

/** Whether `npm run desktop:build` has made one here. */
export const made = (into: string): boolean => existsSync(join(root, into));

/** The program of this name that `npm run desktop:build` made, and the folder it was made in. */
export function finished(into: string, name: string): { out: string; program: string } {
  const out = join(root, into);
  const folder = made(into) && readdirSync(out).find((found) => found.endsWith(process.platform === "win32" ? "win32-x64" : `${process.platform}-x64`));
  if (!folder) throw new Error(`There's no ${name} for this computer in ${into}: build the game, then run \`npm run desktop:build\`.`);
  return { out, program: join(out, folder, process.platform === "win32" ? `${name}.exe` : name) };
}

/** The page of a program started with this debugging port. */
export async function pageOf(port: number): Promise<{ browser: Browser; page: Page }> {
  let browser: Browser | undefined;
  await expect(async () => {
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  }).toPass({ timeout: 30_000 });
  const context = browser!.contexts()[0]!;
  await expect.poll(() => context.pages().length, { timeout: 30_000 }).toBe(1);
  const page = context.pages()[0]!;
  page.setDefaultTimeout(30_000);
  return { browser: browser!, page };
}

/** Closes the program as a player does: on Windows this is the message the window's X sends. */
export function shut(child: ChildProcess): void {
  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(child.pid)]);
  else child.kill("SIGTERM");
}

export const ended = (child: ChildProcess, ms: number): Promise<boolean> =>
  new Promise((done) => {
    if (child.exitCode !== null) return done(true);
    const late = setTimeout(() => done(false), ms);
    child.once("exit", () => {
      clearTimeout(late);
      done(true);
    });
  });
