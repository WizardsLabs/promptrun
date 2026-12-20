# defineConfig

Guides: [CLI & config](/guide/cli-config)

```ts
import { defineConfig, loadConfig, DEFAULT_CONFIG } from "@wizardslabs/promptrun";
import type {
  PromptRunConfig,
  JudgeConfig,
  DefaultsConfig,
  BudgetConfig,
  BaselineConfig,
  CloudConfig,
  TraceConfig,
} from "@wizardslabs/promptrun";
```

## `defineConfig(config)`

Merges your options with framework defaults and returns a complete `PromptRunConfig`.

```ts
export default defineConfig({
  testDir: "tests",
  // concurrency: 4,
  // cache: { dir: ".promptrun/cache", judge: true, target: true },
  resultsDir: ".promptrun/results",
  recordDir: ".promptrun/recordings",
  judge: {
    provider: "mock", // "openai" | "anthropic" | "ollama" | "mock"
    model: undefined,
    apiKey: undefined,
    baseUrl: undefined,
    votes: 1,
    temperature: undefined,
    failOnFallback: undefined, // live providers fail the assertion on judge errors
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
  baseline: {
    maxPassRateDrop: 0, // any drop vs --baseline fails
    maxCostIncrease: 0, // any cost increase fails
  },
  prices: {
    // Optional: merge over built-in PRICE_TABLE (USD per 1M tokens)
    // "acme-xl": { prompt: 10, completion: 30 },
  },
  cloud: {
    enabled: undefined,
    projectId: "default",
    apiKey: undefined,
    endpoint: "https://cloud.promptrun.dev",
    upload: "results-only", // "none" | "results-only" | "full"
  },
  reporters: ["json", "junit", "markdown", "html"],
  // Opt-in local traces — inactive unless `file` is set
  // trace: { file: ".promptrun/trace.json", format: "promptrun", maskPii: true },
  plugins: undefined,
  // Named targets for `promptrun run --matrix`. See Model matrix.
  // matrix: { targets: [{ name: "alpha", target: /* TargetHandle */ }] },
});
```

`baseline` supplies defaults for `promptrun run --baseline <path>` (pass-rate / cost regression). CLI `--max-pass-rate-drop` / `--max-cost-increase` override config. See [CI — Baseline regression gate](/guide/ci#baseline-regression-gate).

`trace` is **opt-in**: no file is written unless `trace.file` or CLI `--trace-file` is set. Never registers a global OpenTelemetry `TracerProvider`.

### Field reference

| Field | Type | Default / role |
|-------|------|----------------|
| `testDir` | `string` | `"tests"` — discovery root |
| `concurrency` | `number` | `1` — tests at once inside a suite |
| `cache` | `CacheConfig` | Off unless set. See [Concurrency and cache](/guide/concurrency-cache) |
| `resultsDir` | `string` | `".promptrun/results"` |
| `recordDir` | `string` | `".promptrun/recordings"` |
| `judge` | `JudgeConfig` | `provider: "mock"`, `votes: 1` |
| `defaults.timeoutMs` | `number` | `60_000` |
| `defaults.latencyMs` | `number` | Soft latency hint (optional) |
| `defaults.tags` | `string[]` | Applied when filtering defaults |
| `defaults.repeat` | `number` | `1` — repeats per test |
| `defaults.passRate` | `number` | `1` — min fraction of repeats that must pass |
| `budget.maxCostUsd` | `number` | Abort run when cumulative cost exceeds |
| `baseline.maxPassRateDrop` | `number` | `0` — allowed absolute pass-rate drop vs `--baseline` |
| `baseline.maxCostIncrease` | `number` | `0` — allowed relative cost increase vs baseline |
| `prices` | `Record<string, { prompt, completion }>` | Merged over built-in `PRICE_TABLE` (USD / 1M tokens) |
| `cloud.upload` | `"none" \| "results-only" \| "full"` | `"results-only"` |
| `cloud.endpoint` | `string` | `"https://cloud.promptrun.dev"` |
| `cloud.projectId` | `string` | `"default"` |
| `reporters` | `string[]` | Names consumed by `promptrun/reporters` |
| `trace.file` | `string` | Opt-in local trace path (CLI `--trace-file` wins) |
| `trace.format` | `"promptrun" \| "otlp-json"` | Default `promptrun` |
| `trace.maskPii` | `boolean` | Default `true` |
| `plugins` | `string[]` | Plugin module ids (optional) |
| `matrix.targets` | `{ name, target }[]` | Named targets for `promptrun run --matrix`. See [Model matrix](/guide/model-matrix) |

### Custom prices

Provider list prices change faster than package releases. Pass `prices` to override or extend the built-in table without republishing:

```ts
export default defineConfig({
  prices: {
    "acme-xl": { prompt: 10, completion: 30 },
    "gpt-4o-mini": { prompt: 0.1, completion: 0.4 }, // override built-in
  },
});
```

- Values are **USD per 1M tokens** (`prompt` / `completion`).
- Your keys **merge over** `PRICE_TABLE`; longer substring matches still win (e.g. `gpt-4o-mini` over `gpt-4o`).
- Models that do not match any key fall back to `default` and emit a **one-time console warning** suggesting you add them under `prices`.
- The runner installs the merged table for the duration of `runTests` (targets + judge cost estimates).

Runnable example: [`examples/support-bot/tests/custom-prices.llm.ts`](https://github.com/WizardsLabs/promptrun/blob/main/examples/support-bot/tests/custom-prices.llm.ts) with prices in [`promptrun.config.ts`](https://github.com/WizardsLabs/promptrun/blob/main/examples/support-bot/promptrun.config.ts).

`DEFAULT_CONFIG` is `defineConfig({})`.

## `loadConfig()`

Resolves `promptrun.config.ts` | `.js` | `.mjs` from the project root (via the CLI / engine). Returns the merged config.

Example config: [`examples/support-bot/promptrun.config.ts`](https://github.com/WizardsLabs/promptrun/blob/main/examples/support-bot/promptrun.config.ts).
