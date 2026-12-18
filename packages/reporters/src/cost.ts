import type { Metrics, RunResult } from "@promptrun/core";

/** App (target) cost — excludes judge spend. */
export function appCostUsd(metrics: Pick<Metrics, "costUsd">): number {
  return metrics.costUsd;
}

/** Judge LLM cost tracked separately from the app under test. */
export function judgeCostUsd(metrics: Pick<Metrics, "judgeCostUsd">): number {
  return metrics.judgeCostUsd;
}

/** App + judge for budgeting / totals display. */
export function totalCostUsd(
  metrics: Pick<Metrics, "costUsd" | "judgeCostUsd">,
): number {
  return metrics.costUsd + metrics.judgeCostUsd;
}

export function formatUsd(n: number): string {
  return `$${n.toFixed(6)}`;
}

export function summaryAppCostUsd(result: RunResult): number {
  return result.summary.totalCostUsd;
}

export function summaryJudgeCostUsd(result: RunResult): number {
  return result.summary.totalJudgeCostUsd;
}

export function summaryCombinedCostUsd(result: RunResult): number {
  return result.summary.totalCostUsd + result.summary.totalJudgeCostUsd;
}

/** One-line breakdown used by Markdown / HTML reporters. */
export function formatCostBreakdownLine(result: RunResult): string {
  const app = summaryAppCostUsd(result);
  const judge = summaryJudgeCostUsd(result);
  const total = summaryCombinedCostUsd(result);
  return `App ${formatUsd(app)} · Judge ${formatUsd(judge)} · Total ${formatUsd(total)}`;
}

export function formatCaseCostBreakdown(metrics: Metrics): string {
  return `app ${formatUsd(appCostUsd(metrics))} · judge ${formatUsd(judgeCostUsd(metrics))}`;
}
