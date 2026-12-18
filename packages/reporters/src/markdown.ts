import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { RunResult } from "@promptrun/core";

export function reportMarkdown(result: RunResult, outDir: string): void {
  mkdirSync(outDir, { recursive: true });
  const lines: string[] = [
    `# PromptRun Report`,
    ``,
    `**Status:** ${result.status}  `,
    `**Duration:** ${result.durationMs}ms  `,
    `**Passed:** ${result.summary.passed} / ${result.summary.total}  `,
    `**Failed:** ${result.summary.failed} · **Flaky:** ${result.summary.flaky}  `,
    `**Cost:** $${result.summary.totalCostUsd.toFixed(6)} (judge $${result.summary.totalJudgeCostUsd.toFixed(6)})`,
    ``,
  ];

  for (const suite of result.suites) {
    lines.push(`## ${suite.title}`, ``);
    for (const t of suite.tests) {
      const icon =
        t.status === "passed" ? "✅" : t.status === "flaky" ? "⚠️" : "❌";
      lines.push(`- ${icon} **${t.title}** (\`${t.status}\`, ${t.durationMs}ms)`);
      for (const a of t.assertions.filter((x) => !x.passed)) {
        lines.push(`  - \`${a.name}\`: ${a.message ?? "failed"}`);
      }
    }
    lines.push(``);
  }

  writeFileSync(join(outDir, "report.md"), lines.join("\n"));
}
