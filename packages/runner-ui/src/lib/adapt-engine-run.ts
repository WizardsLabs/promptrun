import type {
  AssertionResult,
  RunResult,
  RunStatus,
  TestCaseResult,
  TimelineStep,
} from "./types";

/** Subset of `@promptrun/core` RunResult used by the engine API. */
export interface EngineTimelineEvent {
  ts: number;
  type: string;
  suite?: string;
  testId?: string;
  testTitle?: string;
  message?: string;
  data?: unknown;
}

export interface EngineAssertion {
  name: string;
  passed: boolean;
  message?: string;
  expected?: unknown;
  actual?: unknown;
  score?: number;
  judgeVotes?: boolean[];
}

export interface EngineTestResult {
  id: string;
  title: string;
  suite: string;
  tags: string[];
  status: string;
  durationMs: number;
  assertions: EngineAssertion[];
  metrics: {
    latencyMs: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    costUsd: number;
    judgeCostUsd: number;
  };
  error?: string;
  repeats?: number;
  passRate?: number;
}

export interface EngineRunResult {
  schemaVersion?: string;
  version?: string;
  id: string;
  startedAt: string;
  finishedAt: string;
  durationMs?: number;
  status: string;
  suites: Array<{
    title?: string;
    name?: string;
    tests: EngineTestResult[];
    durationMs?: number;
    status?: string;
  }>;
  summary?: {
    total: number;
    passed: number;
    failed: number;
    flaky: number;
    skipped: number;
    error: number;
    totalCostUsd: number;
    totalJudgeCostUsd: number;
  };
  timeline?: EngineTimelineEvent[];
  totals?: RunResult["totals"];
  label?: string;
  watchMode?: boolean;
}

const UI_STATUSES = new Set<RunStatus>([
  "passed",
  "failed",
  "flaky",
  "pending",
  "running",
]);

function asUiStatus(status: string): RunStatus {
  if (UI_STATUSES.has(status as RunStatus)) return status as RunStatus;
  if (status === "error" || status === "skipped") return "failed";
  return "pending";
}

function isUiRun(run: EngineRunResult): run is EngineRunResult & RunResult {
  return (
    run.version === "1.0.0" &&
    Array.isArray(run.suites) &&
    run.suites.every((s) => {
      const name = (s as { name?: string }).name;
      return (
        typeof name === "string" &&
        Array.isArray(s.tests) &&
        s.tests.every((t) =>
          Array.isArray((t as { steps?: unknown }).steps),
        )
      );
    })
  );
}

function mapAssertion(a: EngineAssertion): AssertionResult {
  return {
    name: a.name,
    passed: a.passed,
    expected: a.expected,
    actual: a.actual,
    score: a.score,
    explanation: a.message,
  };
}

function toolTitle(
  phase: "call" | "result",
  data: unknown,
  message?: string,
): string {
  const name =
    data &&
    typeof data === "object" &&
    "name" in data &&
    typeof (data as { name: unknown }).name === "string"
      ? (data as { name: string }).name
      : (message ?? "tool");
  return phase === "result" ? `${name} → result` : name;
}

function streamTitle(data: unknown, message?: string): string {
  if (data && typeof data === "object" && "index" in data) {
    const index = (data as { index: unknown }).index;
    if (typeof index === "number") return `stream chunk #${index}`;
  }
  return message ?? "stream chunk";
}

/**
 * Map engine timeline events for one test into runner-ui step rail entries.
 * First-class: `tool:call`, `tool:result`, `stream:chunk`, plus step/assert/ask.
 */
export function timelineEventsToSteps(
  events: EngineTimelineEvent[],
  test: EngineTestResult,
): TimelineStep[] {
  const forTest = events.filter(
    (e) => e.testId === test.id || (!e.testId && e.testTitle === test.title),
  );

  const steps: TimelineStep[] = [];
  let i = 0;

  for (const event of forTest) {
    const id = `${test.id}:ev:${i++}`;
    switch (event.type) {
      case "ask":
        steps.push({
          id,
          type: "input",
          title: event.message || "Ask",
          timestamp: event.ts,
          data: event.data ?? { message: event.message },
        });
        break;
      case "step":
        steps.push({
          id,
          type: "call",
          title: event.message || "Step",
          timestamp: event.ts,
          data: event.data ?? { step: event.message },
        });
        break;
      case "tool:call":
        steps.push({
          id,
          type: "tool",
          title: toolTitle("call", event.data, event.message),
          timestamp: event.ts,
          data: event.data,
          status: "running",
        });
        break;
      case "tool:result":
        steps.push({
          id,
          type: "tool",
          title: toolTitle("result", event.data, event.message),
          timestamp: event.ts,
          data: event.data,
          status: "passed",
        });
        break;
      case "stream:chunk":
        steps.push({
          id,
          type: "stream",
          title: streamTitle(event.data, event.message),
          timestamp: event.ts,
          data: event.data,
        });
        break;
      case "assert":
        steps.push({
          id,
          type: "assertion",
          title: event.message || "Assertion",
          timestamp: event.ts,
          data: event.data,
          status:
            event.data &&
            typeof event.data === "object" &&
            "passed" in event.data &&
            (event.data as { passed: unknown }).passed === false
              ? "failed"
              : "passed",
        });
        break;
      case "log":
        steps.push({
          id,
          type: "response",
          title: event.message || "Log",
          timestamp: event.ts,
          data: event.data ?? { message: event.message },
        });
        break;
      default:
        break;
    }
  }

  if (steps.length === 0 && test.assertions.length > 0) {
    for (const a of test.assertions) {
      steps.push({
        id: `${test.id}:assert:${a.name}`,
        type: "assertion",
        title: a.name,
        timestamp: Date.parse(test.id) || Date.now(),
        data: a,
        status: a.passed ? "passed" : "failed",
      });
    }
  }

  steps.push({
    id: `${test.id}:metric`,
    type: "metric",
    title: "Case metrics",
    timestamp: (steps.at(-1)?.timestamp ?? Date.now()) + 1,
    data: {
      inputTokens: test.metrics.promptTokens,
      outputTokens: test.metrics.completionTokens,
      costUsd: test.metrics.costUsd,
      judgeCostUsd: test.metrics.judgeCostUsd,
      latencyMs: test.metrics.latencyMs,
    },
  });

  return steps;
}

function adaptTest(
  test: EngineTestResult,
  timeline: EngineTimelineEvent[],
): TestCaseResult {
  return {
    id: test.id,
    suite: test.suite,
    title: test.title,
    status: asUiStatus(test.status),
    tags: test.tags,
    steps: timelineEventsToSteps(timeline, test),
    assertions: test.assertions.map(mapAssertion),
    metrics: {
      inputTokens: test.metrics.promptTokens,
      outputTokens: test.metrics.completionTokens,
      costUsd: test.metrics.costUsd,
      latencyMs: test.metrics.latencyMs,
      judgeCostUsd: test.metrics.judgeCostUsd,
    },
  };
}

/**
 * Convert a core / engine `RunResult` into the runner-ui view model.
 * Already-adapted UI runs (demo fixtures) pass through unchanged.
 */
export function adaptEngineRun(raw: EngineRunResult | RunResult): RunResult {
  if (isUiRun(raw as EngineRunResult)) {
    return raw as RunResult;
  }

  const engine = raw as EngineRunResult;
  const timeline = engine.timeline ?? [];
  const suites = engine.suites.map((suite) => ({
    name: suite.name ?? suite.title ?? "suite",
    tests: suite.tests.map((t) => adaptTest(t, timeline)),
  }));

  const summary = engine.summary;
  const totals = engine.totals ?? {
    passed: summary?.passed ?? 0,
    failed: (summary?.failed ?? 0) + (summary?.error ?? 0),
    flaky: summary?.flaky ?? 0,
    pending: summary?.skipped ?? 0,
    costUsd: summary?.totalCostUsd ?? 0,
    judgeCostUsd: summary?.totalJudgeCostUsd,
    latencyMs: engine.durationMs ?? 0,
  };

  return {
    version: "1.0.0",
    id: engine.id,
    label: engine.label,
    startedAt: engine.startedAt,
    finishedAt: engine.finishedAt,
    status: asUiStatus(engine.status),
    watchMode: engine.watchMode,
    suites,
    totals,
  };
}

/** True when the payload is a core/engine run (or already-adapted UI run). */
export function tryAdaptEngineRun(raw: unknown): RunResult | null {
  if (!raw || typeof raw !== "object") return null;
  if ("error" in raw && !("suites" in raw)) return null;
  try {
    return adaptEngineRun(raw as EngineRunResult | RunResult);
  } catch {
    return null;
  }
}

/** Patch a case status to `running` while a live rerun is in flight. */
export function markTestRunning(
  run: RunResult,
  testId: string,
): RunResult {
  return {
    ...run,
    status: "running",
    suites: run.suites.map((suite) => ({
      ...suite,
      tests: suite.tests.map((t) =>
        t.id === testId ? { ...t, status: "running" as const } : t,
      ),
    })),
  };
}

/** Merge a single-case result into the previous UI run (preserve siblings). */
export function mergeSingleCaseRun(
  previous: RunResult,
  next: RunResult,
  testId: string,
): RunResult {
  const nextCase = next.suites
    .flatMap((s) => s.tests)
    .find((t) => t.id === testId);

  if (!nextCase) {
    return next.suites.some((s) => s.tests.length > 0) ? next : previous;
  }

  let found = false;
  const suites = previous.suites.map((suite) => ({
    ...suite,
    tests: suite.tests.map((t) => {
      if (t.id !== testId) return t;
      found = true;
      return nextCase;
    }),
  }));

  if (!found) {
    const suiteName = nextCase.suite;
    const existing = suites.find((s) => s.name === suiteName);
    if (existing) {
      existing.tests = [...existing.tests, nextCase];
    } else {
      suites.push({ name: suiteName, tests: [nextCase] });
    }
  }

  const all = suites.flatMap((s) => s.tests);
  const passed = all.filter((t) => t.status === "passed").length;
  const failed = all.filter((t) => t.status === "failed").length;
  const flaky = all.filter((t) => t.status === "flaky").length;
  const pending = all.filter(
    (t) => t.status === "pending" || t.status === "running",
  ).length;

  return {
    ...previous,
    id: next.id,
    startedAt: next.startedAt,
    finishedAt: next.finishedAt,
    status:
      failed > 0
        ? "failed"
        : flaky > 0
          ? "flaky"
          : pending > 0
            ? "pending"
            : "passed",
    suites,
    totals: {
      passed,
      failed,
      flaky,
      pending,
      costUsd: all.reduce((s, t) => s + t.metrics.costUsd, 0),
      judgeCostUsd: all.reduce((s, t) => s + (t.metrics.judgeCostUsd ?? 0), 0),
      latencyMs: all.reduce((s, t) => s + t.metrics.latencyMs, 0),
    },
  };
}
