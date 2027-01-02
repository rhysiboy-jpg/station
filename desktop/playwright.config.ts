// The check of the finished desktop version: `npm run desktop:check`, after `npm run build` and `npm run desktop:build`. The demo's
// is checked with it if it has been made.
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: ["check.spec.ts", "demo.spec.ts"],
  // One program at a time.
  workers: 1,
  outputDir: "../test-results/desktop",
  // One long play-through; CI's Windows machines draw it all in software.
  timeout: 300_000,
  expect: { timeout: 30_000 },
  reporter: "list",
});
