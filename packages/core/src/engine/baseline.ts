import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { RunResult } from "../types/run-result.js";
import { RunResultSchema } from "../types/run-result.js";

/** Thresholds for comparing a current run against a saved baseline RunResult. */
export interface BaselineThresholds {
  /**
   * Max allowed absolute drop in pass rate (0–1).
   * Example: `0.05` allows pass rate to fall by up to 5 percentage points.
   * Default: `0` (any drop fails).
   */
  maxPassRateDrop?: number;
  /**
   * Max allowed relative increase in total spend (app + judge cost).
   * Example: `0.1` allows up to +10% cost vs baseline.
   * Default: `0` (any increase fails).
   */
  maxCostIncrease?: number;
}

export interface BaselineCompareOptions extends BaselineThresholds {
  /** Path to a baseline RunResult JSON file (absolute or cwd-relative). */
  baselinePath: string;
  /** Working directory used to resolve relative paths. */
  cwd?: string;
}

export interface BaselineMetrics {
  passRate: number;
  totalCostUsd: number;
  scored: number;
  passed: number;
}

export type BaselineRegressionKind = "pass-rate" | "cost";

export interface BaselineRegression {
  kind: BaselineRegressionKind;
  message: string;
  baseline: number;
  current: number;
  threshold: number;
}

export interface BaselineCompareResult {
  ok: boolean;
  baseline: BaselineMetrics;
  current: BaselineMetrics;
  regressions: BaselineRegression[];
}

/** Cases that count toward pass rate (excludes skipped). */
export function scoredCaseCount(summary: RunResult["summary"]): number {
  return Math.max(0, summary.total - summary.skipped);
}

/**
 * Pass rate = passed / scored (failed, flaky, and error all lower the rate).
 * Returns `1` when there are no scored cases.
 */
export function computePassRate(summary: RunResult["summary"]): number {
  const scored = scoredCaseCount(summary);
  if (scored === 0) return 1;
  return summary.passed / scored;
}

/** App cost + judge cost — the total spend gate. */
export function computeTotalSpend(summary: RunResult["summary"]): number {
  return summary.totalCostUsd + summary.totalJudgeCostUsd;
}

export function metricsFromResult(result: RunResult): BaselineMetrics {
  return {
    passRate: computePassRate(result.summary),
    totalCostUsd: computeTotalSpend(result.summary),
    scored: scoredCaseCount(result.summary),
    passed: result.summary.passed,
  };
}

/**
 * Compare a current RunResult to a baseline. Does not mutate either result.
 * Failures are listed in `regressions`; `ok` is true only when the list is empty.
 */
export function compareBaseline(
  current: RunResult,
  baseline: RunResult,
  thresholds: BaselineThresholds = {},
): BaselineCompareResult {
  const maxPassRateDrop = thresholds.maxPassRateDrop ?? 0;
  const maxCostIncrease = thresholds.maxCostIncrease ?? 0;

  if (maxPassRateDrop < 0 || maxPassRateDrop > 1) {
    throw new Error(
      `baseline maxPassRateDrop must be between 0 and 1 (got ${maxPassRateDrop})`,
    );
  }
  if (maxCostIncrease < 0) {
    throw new Error(
      `baseline maxCostIncrease must be >= 0 (got ${maxCostIncrease})`,
    );
  }

  const currentMetrics = metricsFromResult(current);
  const baselineMetrics = metricsFromResult(baseline);
  const regressions: BaselineRegression[] = [];

  const passRateDrop = baselineMetrics.passRate - currentMetrics.passRate;
  if (passRateDrop > maxPassRateDrop + Number.EPSILON) {
    regressions.push({
      kind: "pass-rate",
      message: `Pass rate dropped from ${(baselineMetrics.passRate * 100).toFixed(1)}% to ${(currentMetrics.passRate * 100).toFixed(1)}% (allowed drop ${(maxPassRateDrop * 100).toFixed(1)} pp)`,
      baseline: baselineMetrics.passRate,
      current: currentMetrics.passRate,
      threshold: maxPassRateDrop,
    });
  }

  const baselineCost = baselineMetrics.totalCostUsd;
  const currentCost = currentMetrics.totalCostUsd;
  if (baselineCost <= 0) {
    if (currentCost > Number.EPSILON) {
      regressions.push({
        kind: "cost",
        message: `Cost rose from $0 to $${currentCost.toFixed(6)} (baseline had zero spend)`,
        baseline: baselineCost,
        current: currentCost,
        threshold: maxCostIncrease,
      });
    }
  } else {
    const increase = (currentCost - baselineCost) / baselineCost;
    if (increase > maxCostIncrease + Number.EPSILON) {
      regressions.push({
        kind: "cost",
        message: `Cost rose from $${baselineCost.toFixed(6)} to $${currentCost.toFixed(6)} (+${(increase * 100).toFixed(1)}%; allowed +${(maxCostIncrease * 100).toFixed(1)}%)`,
        baseline: baselineCost,
        current: currentCost,
        threshold: maxCostIncrease,
      });
    }
  }

  return {
    ok: regressions.length === 0,
    baseline: baselineMetrics,
    current: currentMetrics,
    regressions,
  };
}

/** Load and validate a RunResult JSON file for baseline comparison. */
export function loadBaselineResult(
  baselinePath: string,
  cwd = process.cwd(),
): RunResult {
  const absolute = resolve(cwd, baselinePath);
  let raw: string;
  try {
    raw = readFileSync(absolute, "utf8");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Cannot read baseline file ${absolute}: ${msg}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Baseline file is not valid JSON (${absolute}): ${msg}`);
  }

  const result = RunResultSchema.safeParse(parsed);
  if (!result.success) {
    const detail = result.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("; ");
    throw new Error(
      `Baseline file is not a valid RunResult (${absolute}): ${detail}`,
    );
  }
  return result.data as RunResult;
}

/** Load baseline from disk and compare against the current run. */
export function compareToBaselineFile(
  current: RunResult,
  opts: BaselineCompareOptions,
): BaselineCompareResult {
  const baseline = loadBaselineResult(opts.baselinePath, opts.cwd);
  return compareBaseline(current, baseline, {
    maxPassRateDrop: opts.maxPassRateDrop,
    maxCostIncrease: opts.maxCostIncrease,
  });
}

export function printBaselineCompare(
  comparison: BaselineCompareResult,
  baselinePath: string,
): void {
  console.log("");
  console.log("Baseline regression gate");
  console.log("────────────────────────");
  console.log(`  baseline: ${baselinePath}`);
  console.log(
    `  pass rate  ${(comparison.baseline.passRate * 100).toFixed(1)}% → ${(comparison.current.passRate * 100).toFixed(1)}%`,
  );
  console.log(
    `  total cost $${comparison.baseline.totalCostUsd.toFixed(6)} → $${comparison.current.totalCostUsd.toFixed(6)}`,
  );
  if (comparison.ok) {
    console.log("  status: ok (no regressions)");
  } else {
    console.log("  status: REGRESSION");
    for (const r of comparison.regressions) {
      console.log(`  ✗ [${r.kind}] ${r.message}`);
    }
  }
  console.log("");
}
