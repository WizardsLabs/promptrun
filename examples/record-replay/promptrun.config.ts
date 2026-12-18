import { defineConfig } from "@promptrun/core";

export default defineConfig({
  testDir: "tests",
  // Commit-friendly path (repo `.gitignore` ignores `.promptrun/`)
  recordDir: "fixtures/recordings",
  resultsDir: ".promptrun/results",
  judge: {
    provider: "mock",
    votes: 1,
  },
  defaults: {
    timeoutMs: 30_000,
    passRate: 1,
    repeat: 1,
  },
  budget: {
    maxCostUsd: 0.1,
  },
  reporters: ["json", "markdown"],
});
