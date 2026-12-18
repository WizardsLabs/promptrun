# defineConfig

Guides: [CLI & config](/guide/cli-config)

```ts
import { defineConfig, loadConfig, DEFAULT_CONFIG } from "@promptrun/core";
import type {
  PromptRunConfig,
  JudgeConfig,
  DefaultsConfig,
  BudgetConfig,
  CloudConfig,
} from "@promptrun/core";
```

## `defineConfig(config)`

Merges your options with framework defaults and returns a complete `PromptRunConfig`.

```ts
export default defineConfig({
  testDir: "tests",
  resultsDir: ".promptrun/results",
  recordDir: ".promptrun/recordings",
  judge: {
    provider: "mock", // "openai" | "anthropic" | "ollama" | "mock"
    model: undefined,
    apiKey: undefined,
    baseUrl: undefined,
    votes: 1,
    temperature: undefined,
  },
  defaults: {
    timeoutMs: 60_000,
    latencyMs: undefined,
    tags: undefined,
    repeat: 1,
    passRate: 1,
  },
  budget: {
    maxCostUsd: undefined,
  },
  cloud: {
    enabled: undefined,
    projectId: "default",
    apiKey: undefined,
    endpoint: "http://127.0.0.1:4320",
    upload: "results-only", // "none" | "results-only" | "full"
  },
  reporters: ["json", "junit", "markdown", "html"],
  plugins: undefined,
});
```

### Field reference

| Field | Type | Default / role |
|-------|------|----------------|
| `testDir` | `string` | `"tests"` — discovery root |
| `resultsDir` | `string` | `".promptrun/results"` |
| `recordDir` | `string` | `".promptrun/recordings"` |
| `judge` | `JudgeConfig` | `provider: "mock"`, `votes: 1` |
| `defaults.timeoutMs` | `number` | `60_000` |
| `defaults.latencyMs` | `number` | Soft latency hint (optional) |
| `defaults.tags` | `string[]` | Applied when filtering defaults |
| `defaults.repeat` | `number` | `1` — repeats per test |
| `defaults.passRate` | `number` | `1` — min fraction of repeats that must pass |
| `budget.maxCostUsd` | `number` | Abort run when cumulative cost exceeds |
| `cloud.upload` | `"none" \| "results-only" \| "full"` | `"results-only"` |
| `cloud.endpoint` | `string` | `"http://127.0.0.1:4320"` |
| `cloud.projectId` | `string` | `"default"` |
| `reporters` | `string[]` | Names consumed by `@promptrun/reporters` |
| `plugins` | `string[]` | Plugin module ids (optional) |

`DEFAULT_CONFIG` is `defineConfig({})`.

## `loadConfig()`

Resolves `promptrun.config.ts` | `.js` | `.mjs` from the project root (via the CLI / engine). Returns the merged config.

Example config: [`examples/support-bot/promptrun.config.ts`](https://github.com/WizardsLabs/promptrun/blob/main/examples/support-bot/promptrun.config.ts).
