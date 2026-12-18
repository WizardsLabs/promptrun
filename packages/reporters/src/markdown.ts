import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { RunResult } from "@promptrun/core";
import {
  formatCaseCostBreakdown,
  formatCostBreakdownLine,
  formatUsd,
  summaryAppCostUsd,
  summaryCombinedCostUsd,
  summaryJudgeCostUsd,
} from "./cost.js";

export function reportMarkdown(result: RunResult, outDir: string): void {
  mkdirSync(outDir, { recursive: true });
  const app = summaryAppCostUsd(result);
  const judge = summaryJudgeCostUsd(result);
  const total = summaryCombinedCostUsd(result);

  const lines: string[] = [
    `# PromptRun Report`,
    ``,
    `**Status:** ${result.status}  `,
    `**Duration:** ${result.durationMs}ms  `,
    `**Passed:** ${result.summary.passed} / ${result.summary.total}  `,
    `**Failed:** ${result.summary.failed} · **Flaky:** ${result.summary.flaky}  `,
    ``,
    `## Cost breakdown`,
    ``,
    `| Bucket | USD |`,
    `| --- | ---: |`,
    `| App (target under test) | ${formatUsd(app)} |`,
    `| Judge (eval LLM) | ${formatUsd(judge)} |`,
    `| **Total** | **${formatUsd(total)}** |`,
    ``,
    `_${formatCostBreakdownLine(result)}_`,
    ``,
  ];

  for (const suite of result.suites) {
    lines.push(`## ${suite.title}`, ``);
    for (const t of suite.tests) {
      const icon =
        t.status === "passed" ? "✅" : t.status === "flaky" ? "⚠️" : "❌";
      lines.push(
        `- ${icon} **${t.title}** (\`${t.status}\`, ${t.durationMs}ms, ${formatCaseCostBreakdown(t.metrics)})`,
      );
      for (const a of t.assertions.filter((x) => !x.passed)) {
        lines.push(`  - \`${a.name}\`: ${a.message ?? "failed"}`);
      }
    }
    lines.push(``);
  }

  writeFileSync(join(outDir, "report.md"), lines.join("\n"));
}
