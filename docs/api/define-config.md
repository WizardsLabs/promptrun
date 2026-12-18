# defineConfig

Guides: [CLI & config](/guide/cli-config)

```ts
import { defineConfig, loadConfig } from "@promptrun/core";

export default defineConfig({
  testDir?: string
  resultsDir?: string
  recordDir?: string
  judge?: JudgeConfig
  defaults?: { timeoutMs?, latencyMs?, tags?, repeat?, passRate? }
  budget?: { maxCostUsd? }
  baseline?: { maxPassRateDrop?, maxCostIncrease? }
  cloud?: {
    enabled?, projectId?, apiKey?, endpoint?,
    upload?: "none" | "results-only" | "full"
  }
  reporters?: string[]
  plugins?: string[]
})
```

`baseline` supplies defaults for `promptrun run --baseline <path>` (pass-rate / cost regression). CLI `--max-pass-rate-drop` / `--max-cost-increase` override config.

`defineConfig` merges your options with framework defaults (`judge.provider: "mock"`, `cloud.upload: "results-only"`, etc.).

`loadConfig()` resolves `promptrun.config.ts` | `.js` | `.mjs` from the project root.
