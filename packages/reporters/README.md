# packages/reporters

Workspace source for JUnit, JSON, Markdown, and HTML reporters, plus a compact PR comment formatter. Published as a subpath of the npm package:

```bash
npm install @wizardslabs/promptrun
```

```ts
import { writeReports, formatPrComment } from "@wizardslabs/promptrun/reporters";
await writeReports(result, ".promptrun/results");
const body = formatPrComment(result); // sticky Markdown for `gh` / Actions
```

This workspace package depends on `@promptrun/core` only (no provider SDKs, no UI). The npm package vendors it; consumers do not install `@promptrun/reporters` separately.

Markdown and HTML surface an **App / Judge / Total** cost breakdown (`costUsd` vs `judgeCostUsd`). Helpers are exported from `promptrun/reporters` (`formatCostBreakdownLine`, …). Coverage: `src/cost-breakdown.test.ts`.
