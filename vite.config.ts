/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import { allLicensed } from "./licences/ships.ts";

export default defineConfig({
  // Relative asset paths so the build works under /station/ on GitHub Pages.
  base: "./",
  plugins: [allLicensed()],
  worker: { plugins: () => [allLicensed()] },
  test: {
    include: ["src/**/*.test.ts", "desktop/**/*.test.ts", "licences/**/*.test.ts"],
    // The full campaign playthrough (*.slow.test.ts) takes over a minute, most
    // of a run, so the everyday `npm test` leaves it out; `npm run test:all`
    // and CI include it.
    exclude: process.env.SLOW ? [] : ["src/**/*.slow.test.ts"],
    // Simulation tests run thousands of ticks, and CI runners are about 2.5x
    // slower than a laptop, more so while the long campaign run shares them.
    testTimeout: 20_000,
  },
});
