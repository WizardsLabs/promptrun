import type { PromptRunConfig } from "../types/config.js";

export function defineConfig(config: PromptRunConfig): PromptRunConfig {
  return {
    testDir: "tests",
    resultsDir: ".promptrun/results",
    recordDir: ".promptrun/recordings",
    defaults: {
      timeoutMs: 60_000,
      passRate: 1,
      repeat: 1,
      ...config.defaults,
    },
    judge: {
      provider: "mock",
      votes: 1,
      ...config.judge,
    },
    budget: {
      ...config.budget,
    },
    cloud: {
      upload: "results-only",
      endpoint: "http://127.0.0.1:4320",
      projectId: "default",
      ...config.cloud,
    },
    ...config,
  };
}

export const DEFAULT_CONFIG = defineConfig({});
