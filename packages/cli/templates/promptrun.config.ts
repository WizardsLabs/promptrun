import { defineConfig } from "@promptrun/core";

export default defineConfig({
  testDir: "tests",
  judge: { provider: "mock", votes: 1 },
  defaults: {
    timeoutMs: 60_000,
    passRate: 1,
  },
  budget: {
    maxCostUsd: 1,
  },
  reporters: ["json", "junit", "markdown", "html"],
});
