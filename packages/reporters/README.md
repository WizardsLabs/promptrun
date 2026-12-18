# @promptrun/reporters

JUnit, JSON, Markdown, and HTML reporters for PromptRun `RunResult`.

```ts
import { writeReports } from "@promptrun/reporters";
await writeReports(result, ".promptrun/results");
```

Markdown and HTML surface an **App / Judge / Total** cost breakdown (`costUsd` vs `judgeCostUsd`). Helpers are exported from `@promptrun/reporters` (`formatCostBreakdownLine`, …). Coverage: `src/cost-breakdown.test.ts`.
