import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  compareBaseline,
  compareToBaselineFile,
  computePassRate,
  computeTotalSpend,
  loadBaselineResult,
} from "./baseline.js";
import {
  RUN_RESULT_SCHEMA_VERSION,
  type RunResult,
} from "../types/run-result.js";

function makeResult( partial: {
  id?: string;
  status?: RunResult["status"];
  summary: Partial<RunResult["summary"]> &
    Pick<RunResult["summary"], "total" | "passed">;
}): RunResult {
  return {
    schemaVersion: RUN_RESULT_SCHEMA_VERSION,
    id: partial.id ?? "run-test",
    startedAt: "2026-01-01T00:00:00.000Z",
    finishedAt: "2026-01-01T00:00:01.000Z",
    durationMs: 1000,
    status: partial.status ?? "passed",
    suites: [],
    summary: {
      failed: 0,
      flaky: 0,
      skipped: 0,
      error: 0,
      totalCostUsd: 0,
      totalJudgeCostUsd: 0,
      ...partial.summary,
    },
    timeline: [],
  };
}

describe("baseline compare", () => {
  it("computes pass rate excluding skipped", () => {
    expect(
      computePassRate({
        total: 10,
        passed: 8,
        failed: 1,
        flaky: 0,
        skipped: 1,
        error: 0,
        totalCostUsd: 0,
        totalJudgeCostUsd: 0,
      }),
    ).toBeCloseTo(8 / 9);
  });

  it("sums app + judge cost", () => {
    expect(
      computeTotalSpend({
        total: 1,
        passed: 1,
        failed: 0,
        flaky: 0,
        skipped: 0,
        error: 0,
        totalCostUsd: 0.01,
        totalJudgeCostUsd: 0.002,
      }),
    ).toBeCloseTo(0.012);
  });

  it("passes when metrics match baseline", () => {
    const baseline = makeResult({
      summary: { total: 4, passed: 4, totalCostUsd: 0.01 },
    });
    const current = makeResult({
      id: "run-current",
      summary: { total: 4, passed: 4, totalCostUsd: 0.01 },
    });
    const result = compareBaseline(current, baseline);
    expect(result.ok).toBe(true);
    expect(result.regressions).toHaveLength(0);
  });

  it("fails on pass-rate drop beyond threshold", () => {
    const baseline = makeResult({
      summary: { total: 10, passed: 10, totalCostUsd: 0.01 },
    });
    const current = makeResult({
      id: "run-current",
      status: "failed",
      summary: {
        total: 10,
        passed: 8,
        failed: 2,
        totalCostUsd: 0.01,
      },
    });
    const strict = compareBaseline(current, baseline);
    expect(strict.ok).toBe(false);
    expect(strict.regressions.some((r) => r.kind === "pass-rate")).toBe(true);

    const allowed = compareBaseline(current, baseline, {
      maxPassRateDrop: 0.2,
    });
    expect(allowed.ok).toBe(true);
  });

  it("fails on cost increase beyond threshold", () => {
    const baseline = makeResult({
      summary: { total: 2, passed: 2, totalCostUsd: 0.01 },
    });
    const current = makeResult({
      id: "run-current",
      summary: { total: 2, passed: 2, totalCostUsd: 0.015 },
    });
    const strict = compareBaseline(current, baseline);
    expect(strict.ok).toBe(false);
    expect(strict.regressions.some((r) => r.kind === "cost")).toBe(true);

    const allowed = compareBaseline(current, baseline, {
      maxCostIncrease: 0.6,
    });
    expect(allowed.ok).toBe(true);
  });

  it("treats any positive spend as cost regression when baseline is zero", () => {
    const baseline = makeResult({
      summary: { total: 1, passed: 1, totalCostUsd: 0 },
    });
    const current = makeResult({
      id: "run-current",
      summary: { total: 1, passed: 1, totalCostUsd: 0.0001 },
    });
    const result = compareBaseline(current, baseline);
    expect(result.ok).toBe(false);
    expect(result.regressions[0]?.kind).toBe("cost");
  });

  it("loads fixture files and compares via path", () => {
    const dir = mkdtempSync(join(tmpdir(), "promptrun-baseline-"));
    const baseline = makeResult({
      id: "baseline",
      summary: { total: 2, passed: 2, totalCostUsd: 0.002 },
    });
    const path = join(dir, "baseline.json");
    writeFileSync(path, JSON.stringify(baseline));

    const loaded = loadBaselineResult(path);
    expect(loaded.id).toBe("baseline");

    const current = makeResult({
      id: "current",
      summary: { total: 2, passed: 1, failed: 1, totalCostUsd: 0.002 },
    });
    const comparison = compareToBaselineFile(current, {
      baselinePath: path,
      maxPassRateDrop: 0,
    });
    expect(comparison.ok).toBe(false);
  });
});
