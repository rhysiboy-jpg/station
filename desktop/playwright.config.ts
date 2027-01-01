// The check of the finished desktop version: `npm run desktop:check`, after `npm run build` and `npm run desktop:build`.
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "check.spec.ts",
  outputDir: "../test-results/desktop",
  // One long play-through; CI's Windows machines draw it all in software.
  timeout: 300_000,
  expect: { timeout: 30_000 },
  reporter: "list",
});
