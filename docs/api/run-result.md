# RunResult

Guides: [How it works](/guide/how-it-works) · [CLI & config](/guide/cli-config)

Versioned JSON contract (`schemaVersion: "1.0.0"`) produced by the engine and consumed by reporters, the visual runner, and optional cloud upload.

```ts
import { RunResultSchema, RUN_RESULT_SCHEMA_VERSION } from "@promptrun/core";
// or: import type { RunResult } from "@promptrun/core/schema"
```

Shape (simplified):

```ts
{
  schemaVersion: "1.0.0"
  id: string
  startedAt: string
  finishedAt: string
  durationMs: number
  status: "passed" | "failed" | "flaky" | "skipped" | "error"
  suites: Array<{
    title: string
    status: string
    durationMs: number
    tests: TestResult[]
  }>
  summary: {
    total: number
    passed: number
    failed: number
    flaky: number
    skipped: number
    error: number
    totalCostUsd: number
    totalJudgeCostUsd: number
  }
  timeline: TimelineEvent[]
  config?: { testDir?, tags?, repeat?, record? }
}
```

Each `TestResult` includes `assertions`, `metrics`, optional `turns`, `passRate`, and `repeats`.

## Baseline compare

`compareBaseline(current, baseline, thresholds?)` / `compareToBaselineFile(current, { baselinePath, … })` gate a fresh result against a saved RunResult (pass-rate drop and cost increase). Used by `promptrun run --baseline`. See [CI — Baseline regression gate](/guide/ci#baseline-regression-gate).

## Reporters

`@promptrun/reporters` writes:

| Name | Output |
|------|--------|
| `json` | `report.json` |
| `junit` | `junit.xml` |
| `markdown` | `report.md` |
| `html` | `report.html` |

Engine also writes `.promptrun/results/{runId}.json` and `latest.json`.
