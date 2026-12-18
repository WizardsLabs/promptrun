export type RunStatus =
  | "passed"
  | "failed"
  | "flaky"
  | "pending"
  | "running";

export interface AssertionResult {
  name: string;
  passed: boolean;
  expected?: unknown;
  actual?: unknown;
  score?: number;
  explanation?: string;
  criterion?: string;
}

export interface TimelineStep {
  id: string;
  type:
    | "input"
    | "call"
    | "response"
    | "tool"
    | "stream"
    | "assertion"
    | "metric";
  title: string;
  timestamp: number;
  data: unknown;
  status?: RunStatus;
}

export interface TestCaseResult {
  id: string;
  suite: string;
  title: string;
  status: RunStatus;
  tags: string[];
  steps: TimelineStep[];
  assertions: AssertionResult[];
  metrics: {
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
    latencyMs: number;
    judgeCostUsd?: number;
  };
  repetitions?: TestCaseResult[];
}

export interface RunResult {
  version: "1.0.0";
  id: string;
  label?: string;
  startedAt: string;
  finishedAt: string;
  status: RunStatus;
  watchMode?: boolean;
  suites: { name: string; tests: TestCaseResult[] }[];
  totals: {
    passed: number;
    failed: number;
    flaky: number;
    pending: number;
    /** App / target cost (excludes judge). */
    costUsd: number;
    /** Judge LLM spend for the run. */
    judgeCostUsd?: number;
    latencyMs: number;
  };
}

export interface EngineHealth {
  ok: boolean;
  demo: boolean;
  engineUrl: string;
  message: string;
  /** Engine is watching suite files and will emit `suites:reload` on change. */
  watchMode?: boolean;
  watch?: {
    enabled: boolean;
    reloading?: boolean;
    generation?: number;
    reloadedAt?: string;
    suiteCount?: number;
    error?: string;
  };
}

/** SSE payload from engine `/api/events` (subset used by the visual runner). */
export interface EngineSseEvent {
  ts?: number;
  type: string;
  message?: string;
  data?: {
    reason?: string;
    generation?: number;
    reloadedAt?: string;
    suiteCount?: number;
    testCount?: number;
    ok?: boolean;
    error?: string;
    watchMode?: boolean;
  };
}
