/// <reference types="vitest/config" />
import { defineConfig } from "vite";

export default defineConfig({
  // Relative asset paths so the build works under /station/ on GitHub Pages.
  base: "./",
  test: {
    include: ["src/**/*.test.ts"],
    // Simulation tests run thousands of ticks, and CI runners are about 2.5x
    // slower than a laptop, more so while the long campaign run shares them.
    testTimeout: 20_000,
  },
});
