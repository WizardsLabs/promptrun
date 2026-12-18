import type { RunResult, RunStatus, TestResult } from "@promptrun/core";
import {
  formatCostBreakdownLine,
  formatUsd,
  summaryAppCostUsd,
  summaryCombinedCostUsd,
  summaryJudgeCostUsd,
} from "./cost.js";

/** HTML marker so CI can upsert the same sticky PR comment on re-runs. */
export const PR_COMMENT_MARKER = "<!-- promptrun-report -->";

const STATUS_ICON: Record<RunStatus, string> = {
  passed: "✅",
  failed: "❌",
  flaky: "⚠️",
  skipped: "⏭️",
  error: "💥",
};

export interface FormatPrCommentOptions {
  /** Override the H2 title (default: PromptRun). */
  title?: string;
  /** Max failed/flaky rows to list (default 20). */
  maxDetails?: number;
}

/**
 * Compact Markdown summary for GitHub PR comments:
 * pass / fail / flaky counts + app vs judge cost.
 */
export function formatPrComment(
  result: RunResult,
  opts: FormatPrCommentOptions = {},
): string {
  const title = opts.title ?? "PromptRun";
  const maxDetails = opts.maxDetails ?? 20;
  const icon = STATUS_ICON[result.status] ?? "•";
  const app = summaryAppCostUsd(result);
  const judge = summaryJudgeCostUsd(result);
  const total = summaryCombinedCostUsd(result);
  const { summary } = result;

  const lines: string[] = [
    PR_COMMENT_MARKER,
    `## ${icon} ${title}`,
    ``,
    `| | |`,
    `| --- | ---: |`,
    `| **Status** | \`${result.status}\` |`,
    `| **Passed** | ${summary.passed} / ${summary.total} |`,
    `| **Failed** | ${summary.failed} |`,
    `| **Flaky** | ${summary.flaky} |`,
    `| **Skipped** | ${summary.skipped} |`,
    `| **Duration** | ${result.durationMs}ms |`,
    `| **App cost** | ${formatUsd(app)} |`,
    `| **Judge cost** | ${formatUsd(judge)} |`,
    `| **Total cost** | ${formatUsd(total)} |`,
    ``,
    `_${formatCostBreakdownLine(result)}_`,
    ``,
  ];

  const notable = collectNotableTests(result).slice(0, maxDetails);
  if (notable.length > 0) {
    lines.push(`### Failures & flaky`, ``);
    for (const t of notable) {
      const tIcon = STATUS_ICON[t.status] ?? "•";
      lines.push(
        `- ${tIcon} **${t.suite}** › ${t.title} (\`${t.status}\`)`,
      );
      for (const a of t.assertions.filter((x) => !x.passed).slice(0, 3)) {
        lines.push(`  - \`${a.name}\`: ${a.message ?? "failed"}`);
      }
      if (t.error) {
        lines.push(`  - error: ${truncate(t.error, 200)}`);
      }
    }
    const omitted = collectNotableTests(result).length - notable.length;
    if (omitted > 0) {
      lines.push(``, `_…and ${omitted} more_`);
    }
    lines.push(``);
  }

  lines.push(
    `<sub>Posted by PromptRun · run <code>${result.id}</code></sub>`,
    ``,
  );

  return lines.join("\n");
}

function collectNotableTests(result: RunResult): TestResult[] {
  const out: TestResult[] = [];
  for (const suite of result.suites) {
    for (const t of suite.tests) {
      if (t.status === "failed" || t.status === "flaky" || t.status === "error") {
        out.push(t);
      }
    }
  }
  return out;
}

function truncate(s: string, n: number): string {
  const oneLine = s.replace(/\s+/g, " ").trim();
  return oneLine.length <= n ? oneLine : `${oneLine.slice(0, n - 1)}…`;
}
