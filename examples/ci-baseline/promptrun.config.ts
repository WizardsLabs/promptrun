import { defineConfig } from "@promptrun/core";

export default defineConfig({
  testDir: "tests",
  resultsDir: ".promptrun/results",
  judge: {
    provider: "mock",
    votes: 1,
  },
  defaults: {
    timeoutMs: 10_000,
    passRate: 1,
    repeat: 1,
  },
  /** Defaults for `promptrun run --baseline …` (CLI flags override). */
  baseline: {
    maxPassRateDrop: 0,
    maxCostIncrease: 0.25,
  },
  reporters: ["json", "markdown"],
});
