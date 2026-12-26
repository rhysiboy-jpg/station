// Browser smoke tests (spec: a few, not detailed). Run with `npm run e2e`.
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  // How long to wait before calling a page stuck. CI's machines can be half as fast as each other; a test that passes never waits this out.
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: { baseURL: "http://localhost:4173/", viewport: { width: 1400, height: 900 } },
  webServer: {
    command: "npm run build && npx vite preview --port 4173 --strictPort",
    url: "http://localhost:4173/",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
