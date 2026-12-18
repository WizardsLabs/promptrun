# @promptrun/reporters

JUnit, JSON, Markdown, and HTML reporters for PromptRun `RunResult`, plus a compact PR comment formatter.

```ts
import { writeReports, formatPrComment } from "@promptrun/reporters";
await writeReports(result, ".promptrun/results");
const body = formatPrComment(result); // sticky Markdown for `gh` / Actions
```

Runtime dependency: **`@promptrun/core` only** (no provider SDKs, no UI). Part of the lean consumer install with `@promptrun/cli`.

Markdown and HTML surface an **App / Judge / Total** cost breakdown (`costUsd` vs `judgeCostUsd`). Helpers are exported from `@promptrun/reporters` (`formatCostBreakdownLine`, …). Coverage: `src/cost-breakdown.test.ts`.