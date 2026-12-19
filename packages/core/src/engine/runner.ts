import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PromptRunConfig } from "../types/config.js";
import type {
  RunResult,
  RunStatus,
  SuiteResult,
  TestResult,
  TimelineEvent,
  Metrics,
} from "../types/run-result.js";
import { RUN_RESULT_SCHEMA_VERSION } from "../types/run-result.js";
import { discoverTests } from "./discover.js";
import { loadTestFiles } from "./load-tests.js";
import { stableTestId, runId } from "./ids.js";
import {
  emptyMetrics,
  mergeMetrics,
  setActivePriceTable,
  PRICE_TABLE,
} from "./metrics.js";
import { runWithTestContext, type TestContext } from "./context.js";
import { setActiveCache } from "./cache.js";
import { createRecorder, setActiveRecorder } from "../record/index.js";
import { AssertionError } from "../assert/expect.js";
import type { RegisteredTest } from "../api/registry.js";
import { resolveJudgeConfig, resolveTestRunParams } from "./test-options.js";

export interface RunOptions {
  cwd?: string;
  config: PromptRunConfig;
  tags?: string[];
  repeat?: number;
  record?: boolean;
  testId?: string;
  onEvent?: (event: TimelineEvent) => void;
  /** Override config.concurrency. Default 1 keeps the historical sequential run. */
  concurrency?: number;
  /** Enable the request cache for this run. */
  cache?: boolean;
}

async function mapPool<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  const width = Math.max(1, Math.min(limit, items.length || 1));
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const index = next++;
      await fn(items[index]!);
    }
  }
  await Promise.all(Array.from({ length: width }, () => worker()));
}

function emit(
  timeline: TimelineEvent[],
  event: TimelineEvent,
  onEvent?: (e: TimelineEvent) => void,
): void {
  timeline.push(event);
  onEvent?.(event);
}

function statusFromAssertions(
  assertions: { passed: boolean }[],
  error?: string,
): RunStatus {
  if (error) return "error";
  if (assertions.length === 0) return "passed";
  return assertions.every((a) => a.passed) ? "passed" : "failed";
}

function aggregateRepeatStatus(
  results: RunStatus[],
  passRate: number,
): { status: RunStatus; rate: number } {
  const passed = results.filter((s) => s === "passed").length;
  const rate = results.length === 0 ? 0 : passed / results.length;
  if (rate >= passRate && rate < 1 && results.length > 1) {
    return { status: "flaky", rate };
  }
  if (rate >= passRate) return { status: "passed", rate };
  if (results.some((s) => s === "error")) return { status: "error", rate };
  return { status: "failed", rate };
}

async function runSingleTest(
  test: RegisteredTest,
  opts: RunOptions,
  timeline: TimelineEvent[],
): Promise<TestResult> {
  const id = stableTestId(test.suite, test.title, test.eachIndex);
  const started = Date.now();
  const ctx: TestContext = {
    suite: test.suite,
    title: test.title,
    testId: id,
    tags: test.tags,
    assertions: [],
    judgeConfig: resolveJudgeConfig(opts.config.judge, test),
    judgeCostUsd: 0,
    timeline: [],
    steps: [],
  };

  emit(
    timeline,
    {
      ts: Date.now(),
      type: "test:start",
      suite: test.suite,
      testId: id,
      testTitle: test.title,
    },
    opts.onEvent,
  );

  let error: string | undefined;
  await runWithTestContext(ctx, async () => {
    try {
      await test.fn();
    } catch (e) {
      if (e instanceof AssertionError) {
        // already recorded
      } else {
        error = e instanceof Error ? e.message : String(e);
        ctx.assertions.push({
          name: "error",
          passed: false,
          message: error,
        });
      }
    }
  });

  const status = statusFromAssertions(ctx.assertions, error);
  const durationMs = Date.now() - started;
  const metrics: Metrics = {
    ...emptyMetrics(),
    latencyMs: durationMs,
    judgeCostUsd: ctx.judgeCostUsd,
  };

  const result: TestResult = {
    id,
    title: test.title,
    suite: test.suite,
    tags: test.tags,
    status,
    durationMs,
    assertions: ctx.assertions,
    metrics,
    error,
  };

  emit(
    timeline,
    {
      ts: Date.now(),
      type: "test:end",
      suite: test.suite,
      testId: id,
      testTitle: test.title,
      message: status,
      data: { status, durationMs },
    },
    opts.onEvent,
  );

  timeline.push(...ctx.timeline);
  return result;
}

export async function runTests(opts: RunOptions): Promise<RunResult> {
  const cwd = opts.cwd ?? process.cwd();
  const testDir = join(cwd, opts.config.testDir ?? "tests");
  const files = discoverTests(testDir);
  const suites = await loadTestFiles(files);

  const tags = opts.tags?.length
    ? opts.tags
    : opts.config.defaults?.tags;
  /** Run-level / CLI default recorded on RunResult.config; tests may override */
  const defaultRepeat = Math.max(
    1,
    opts.repeat ?? opts.config.defaults?.repeat ?? 1,
  );
  const record = opts.record ?? false;

  const recorder = createRecorder({
    enabled: record,
    dir: join(cwd, opts.config.recordDir ?? ".promptrun/recordings"),
    suite: "run",
    mask: true,
  });
  setActiveRecorder(recorder);
  setActivePriceTable(opts.config.prices ?? PRICE_TABLE);
  const cacheEnabled = opts.cache ?? Boolean(opts.config.cache);
  setActiveCache(
    cacheEnabled
      ? typeof opts.config.cache === "object"
        ? opts.config.cache
        : {}
      : null,
    cwd,
  );
  const concurrency = Math.max(
    1,
    opts.concurrency ?? opts.config.concurrency ?? 1,
  );

  try {
    const runStarted = Date.now();
    const startedAt = new Date(runStarted).toISOString();
    const timeline: TimelineEvent[] = [];
    const id = runId();
    let cumulativeCost = 0;
    const maxCost = opts.config.budget?.maxCostUsd;

    const suiteResults: SuiteResult[] = [];
    const availableTags = [
      ...new Set(suites.flatMap((s) => s.tests.flatMap((t) => t.tags))),
    ].sort();

    for (const suite of suites) {
      emit(
        timeline,
        { ts: Date.now(), type: "suite:start", suite: suite.title },
        opts.onEvent,
      );
      const suiteStart = Date.now();
      const tests: TestResult[] = [];

      const selected = suite.tests.filter((test) => {
        if (tags?.length && !test.tags.some((t) => tags.includes(t))) {
          return false;
        }
        const tid = stableTestId(test.suite, test.title, test.eachIndex);
        if (opts.testId && opts.testId !== tid) return false;
        return true;
      });
      const slots: Array<TestResult | undefined> = new Array(selected.length);

      await mapPool(selected, concurrency, async (test) => {
        const index = selected.indexOf(test);
        const tid = stableTestId(test.suite, test.title, test.eachIndex);

        if (maxCost !== undefined && cumulativeCost > maxCost) {
          slots[index] = {
            id: tid,
            title: test.title,
            suite: test.suite,
            tags: test.tags,
            status: "skipped",
            durationMs: 0,
            assertions: [
              {
                name: "budget",
                passed: false,
                message: `Skipped: budget maxCostUsd $${maxCost} exceeded`,
              },
            ],
            metrics: emptyMetrics(),
            error: "budget exceeded",
          };
          return;
        }

        const { repeat, passRate } = resolveTestRunParams(test, {
          runRepeat: opts.repeat,
          defaults: opts.config.defaults,
        });

        const repeats: TestResult[] = [];
        for (let i = 0; i < repeat; i++) {
          repeats.push(await runSingleTest(test, opts, timeline));
        }

        const { status, rate } = aggregateRepeatStatus(
          repeats.map((r) => r.status),
          passRate,
        );
        const mergedMetrics = mergeMetrics(...repeats.map((r) => r.metrics));
        cumulativeCost += mergedMetrics.costUsd + mergedMetrics.judgeCostUsd;

        const primary = repeats[repeats.length - 1]!;
        slots[index] = {
          ...primary,
          status,
          metrics: mergedMetrics,
          assertions: primary.assertions,
          passRate: rate,
          repeats: repeat,
          durationMs: repeats.reduce((s, r) => s + r.durationMs, 0),
        };
      });
      tests.push(...slots.filter((item): item is TestResult => Boolean(item)));

      const suiteStatus: RunStatus = tests.some((t) => t.status === "failed" || t.status === "error")
        ? "failed"
        : tests.some((t) => t.status === "flaky")
          ? "flaky"
          : "passed";

      suiteResults.push({
        title: suite.title,
        tests,
        durationMs: Date.now() - suiteStart,
        status: suiteStatus,
      });

      emit(
        timeline,
        {
          ts: Date.now(),
          type: "suite:end",
          suite: suite.title,
          message: suiteStatus,
        },
        opts.onEvent,
      );
    }

    recorder.flush();

    const allTests = suiteResults.flatMap((s) => s.tests);
    const summary = {
      total: allTests.length,
      passed: allTests.filter((t) => t.status === "passed").length,
      failed: allTests.filter((t) => t.status === "failed").length,
      flaky: allTests.filter((t) => t.status === "flaky").length,
      skipped: allTests.filter((t) => t.status === "skipped").length,
      error: allTests.filter((t) => t.status === "error").length,
      totalCostUsd: allTests.reduce((s, t) => s + t.metrics.costUsd, 0),
      totalJudgeCostUsd: allTests.reduce((s, t) => s + t.metrics.judgeCostUsd, 0),
    };

    const status: RunStatus =
      summary.failed > 0 || summary.error > 0
        ? "failed"
        : summary.flaky > 0
          ? "flaky"
          : "passed";

    const finishedAt = new Date().toISOString();
    const result: RunResult = {
      schemaVersion: RUN_RESULT_SCHEMA_VERSION,
      id,
      startedAt,
      finishedAt,
      durationMs: Date.now() - runStarted,
      status,
      suites: suiteResults,
      summary,
      timeline,
      config: {
        testDir: opts.config.testDir,
        tags: tags,
        repeat: defaultRepeat,
        record,
      },
    };

    if (tags?.length && summary.total === 0) {
      console.warn(
        `No tests matched --tag ${tags.join(" ")}. ` +
          (availableTags.length
            ? `Available tags: ${availableTags.join(", ")}.`
            : "No tags are defined on any suite/test."),
      );
      console.warn(
        "Tags are unioned from suite + test; --tag values are OR'd. Example: promptrun run --tag smoke",
      );
    }

    const resultsDir = join(cwd, opts.config.resultsDir ?? ".promptrun/results");
    mkdirSync(resultsDir, { recursive: true });
    writeFileSync(join(resultsDir, `${id}.json`), JSON.stringify(result, null, 2));
    writeFileSync(join(resultsDir, "latest.json"), JSON.stringify(result, null, 2));

    return result;
  } finally {
    setActiveRecorder(null);
    setActivePriceTable(null);
    setActiveCache(null);
  }
}

export function printSummary(result: RunResult): void {
  const { summary } = result;
  console.log("");
  console.log("PromptRun results");
  console.log("─────────────────");
  console.log(
    `  ${summary.passed} passed, ${summary.failed} failed, ${summary.flaky} flaky, ${summary.skipped} skipped (${summary.total} total)`,
  );
  console.log(
    `  duration ${result.durationMs}ms · cost $${summary.totalCostUsd.toFixed(6)} · judge $${summary.totalJudgeCostUsd.toFixed(6)}`,
  );
  if (result.config?.tags?.length) {
    console.log(`  tags filter: ${result.config.tags.join(", ")}`);
  }
  console.log(`  status: ${result.status}`);
  console.log(`  result: .promptrun/results/${result.id}.json`);
  console.log("");

  for (const suite of result.suites) {
    for (const test of suite.tests) {
      if (test.status === "passed") continue;
      console.log(`  ✗ ${suite.title} › ${test.title} (${test.status})`);
      for (const a of test.assertions.filter((x) => !x.passed)) {
        console.log(`      - ${a.name}: ${a.message ?? "failed"}`);
      }
    }
  }
}
