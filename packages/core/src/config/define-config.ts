import type { PromptRunConfig } from "../types/config.js";
import { mergePriceTable } from "../engine/metrics.js";

export function defineConfig(config: PromptRunConfig): PromptRunConfig {
  const { prices: priceOverrides, ...rest } = config;
  return {
    testDir: "tests",
    resultsDir: ".promptrun/results",
    recordDir: ".promptrun/recordings",
    defaults: {
      timeoutMs: 60_000,
      passRate: 1,
      repeat: 1,
      ...rest.defaults,
    },
    judge: {
      provider: "mock",
      votes: 1,
      ...rest.judge,
    },
    budget: {
      ...rest.budget,
    },
    cloud: {
      upload: "results-only",
      endpoint: "http://127.0.0.1:4320",
      projectId: "default",
      ...rest.cloud,
    },
    ...rest,
    /** Always merge so callers get a complete table without republishing the package */
    prices: mergePriceTable(priceOverrides),
  };
}

export const DEFAULT_CONFIG = defineConfig({});
