import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  runWithTestContext,
  type TestContext,
} from "../engine/context.js";
import { emptyMetrics } from "../engine/metrics.js";
import { runId, stableTestId } from "../engine/ids.js";
import {
  RUN_RESULT_SCHEMA_VERSION,
  type RunResult,
  type TestResult,
} from "../types/run-result.js";
import type { JudgeConfig } from "../types/config.js";

const results: TestResult[] = [];
let judgeConfig: JudgeConfig = { provider: "mock", votes: 1 };

export function setAdapterJudge(config: JudgeConfig): void {
  judgeConfig = config;
}

export function recordedAdapterResults(): TestResult[] {
  return [...results];
}

export function resetAdapterResults(): void {
  results.length = 0;
}

/** Run one Vitest/Jest case with a PromptRun test context. */
export async function runAdapterCase(
  title: string,
  fn: () => void | Promise<void>,
  suite = "vitest",
): Promise<void> {
  const started = Date.now();
  const ctx: TestContext = {
    suite,
    title,
    testId: stableTestId(suite, title),
    tags: [],
    assertions: [],
    judgeConfig,
    judgeCostUsd: 0,
    timeline: [],
    steps: [],
  };
  let error: string | undefined;
  try {
    await runWithTestContext(ctx, async () => {
      await fn();
    });
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
    if (ctx.assertions.every((item) => item.passed)) {
      ctx.assertions.push({
        name: "error",
        passed: false,
        message: error,
      });
    }
    results.push(toResult(ctx, started, error));
    throw err;
  }
  results.push(toResult(ctx, started));
}

function toResult(
  ctx: TestContext,
  started: number,
  error?: string,
): TestResult {
  const failed = ctx.assertions.some((item) => !item.passed) || Boolean(error);
  return {
    id: ctx.testId,
    title: ctx.title,
    suite: ctx.suite,
    tags: ctx.tags,
    status: failed ? "failed" : "passed",
    durationMs: Date.now() - started,
    assertions: ctx.assertions,
    metrics: {
      ...emptyMetrics(),
      latencyMs: Date.now() - started,
      judgeCostUsd: ctx.judgeCostUsd,
    },
    error,
  };
}

/** Write a RunResult JSON that `promptrun upload` can send. */
export function writeAdapterRunResult(
  outDir = ".promptrun/results",
  cwd = process.cwd(),
): string {
  const tests = recordedAdapterResults();
  const passed = tests.filter((item) => item.status === "passed").length;
  const failed = tests.filter((item) => item.status === "failed").length;
  const now = new Date().toISOString();
  const result: RunResult = {
    schemaVersion: RUN_RESULT_SCHEMA_VERSION,
    id: runId(),
    startedAt: now,
    finishedAt: now,
    durationMs: tests.reduce((sum, item) => sum + item.durationMs, 0),
    status: failed > 0 ? "failed" : "passed",
    suites: [
      {
        title: tests[0]?.suite ?? "vitest",
        tests,
        durationMs: tests.reduce((sum, item) => sum + item.durationMs, 0),
        status: failed > 0 ? "failed" : "passed",
      },
    ],
    summary: {
      total: tests.length,
      passed,
      failed,
      flaky: 0,
      skipped: 0,
      error: 0,
      totalCostUsd: tests.reduce((sum, item) => sum + item.metrics.costUsd, 0),
      totalJudgeCostUsd: tests.reduce(
        (sum, item) => sum + item.metrics.judgeCostUsd,
        0,
      ),
    },
    timeline: [],
  };
  const dir = join(cwd, outDir);
  mkdirSync(dir, { recursive: true });
  const path = join(dir, "latest.json");
  writeFileSync(path, JSON.stringify(result, null, 2));
  return path;
}
