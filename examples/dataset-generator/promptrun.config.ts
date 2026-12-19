import { defineConfig } from "@wizardslabs/promptrun";

export default defineConfig({
  testDir: "tests",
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
    maxCostUsd: 0.5,
  },
  reporters: ["json", "junit", "markdown", "html"],
});
