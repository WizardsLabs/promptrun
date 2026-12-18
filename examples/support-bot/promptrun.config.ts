import { defineConfig } from "@promptrun/core";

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
  /**
   * Custom / updated model prices (USD per 1M tokens).
   * Merged over the built-in PRICE_TABLE — overrides win; unknown models warn.
   */
  prices: {
    "acme-xl": { prompt: 10, completion: 30 },
    // Example override of a built-in rate without waiting for a package bump:
    // "gpt-4o-mini": { prompt: 0.15, completion: 0.6 },
  },
  reporters: ["json", "junit", "markdown", "html"],
});
