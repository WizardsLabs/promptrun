# RunResult

Guides: [How it works](/guide/how-it-works) · [CLI & config](/guide/cli-config)

Versioned JSON contract (`schemaVersion: "1.0.0"`) produced by the engine and consumed by reporters, the visual runner, and optional cloud upload.

**Additive notes (no schema version bump):**

- **RAG:** `TestResult` may include optional `contexts?: string[]` and `retrieved?: { id: string; text: string }[]`. Runtime answers also expose these on `TargetResponse` (see [RAG testing](/guide/rag)).
- **Streaming:** `TargetResponse` may include `ttftMs` / `streamChunks`; timeline may include `type: "stream:chunk"`.
- **Tools:** timeline may include `type: "tool:call"` and `type: "tool:result"` (name, arguments, result) for runner-ui.
- **Multimodal:** `ConversationTurn` may include optional `images?: AskImage[]`. Timeline may include `type: "ask"` events that summarize image inputs (see [Multimodal inputs](/guide/multimodal)).
- **Audio:** user turns may include `audio?: AskAudioSummary[]` (no raw bytes). Assistant turns and the response may include `transcript`. Timeline `ask` events summarize audio clips (see [Audio turns](/guide/audio)).

```ts
import {
  RunResultSchema,
  RUN_RESULT_SCHEMA_VERSION,
  compareBaseline,
  compareToBaselineFile,
} from "@wizardslabs/promptrun";
import type {
  RunResult,
  RunStatus,
  SuiteResult,
  TestResult,
  AssertionResult,
  Metrics,
  TimelineEvent,
  ToolCall,
  ConversationTurn,
} from "@wizardslabs/promptrun";

// Schema-only package path:
import { RunResultSchema } from "@wizardslabs/promptrun/schema";
```

`RUN_RESULT_SCHEMA_VERSION` is `"1.0.0"`. `RunResultSchema` is the Zod schema used to validate serialized runs.

## Top-level shape

```ts
interface RunResult {
  schemaVersion: "1.0.0";
  id: string;
  startedAt: string;   // ISO
  finishedAt: string;
  durationMs: number;
  status: RunStatus;   // "passed" | "failed" | "flaky" | "skipped" | "error"
  suites: SuiteResult[];
  summary: {
    total: number;
    passed: number;
    failed: number;
    flaky: number;
    skipped: number;
    error: number;
    totalCostUsd: number;
    totalJudgeCostUsd: number;
  };
  timeline: TimelineEvent[];
  config?: {
    testDir?: string;
    tags?: string[];
    repeat?: number;
    record?: boolean;
  };
}
```

## Nested types

Each `TestResult` includes `assertions`, `metrics`, optional `turns`, optional RAG `contexts` / `retrieved`, `passRate`, and `repeats`.

### `SuiteResult`

```ts
{
  title: string;
  tests: TestResult[];
  durationMs: number;
  status: RunStatus;
}
```

### `TestResult`

```ts
{
  id: string;
  title: string;
  suite: string;
  tags: string[];
  status: RunStatus;
  durationMs: number;
  assertions: AssertionResult[];
  metrics: Metrics;
  error?: string;
  turns?: ConversationTurn[];
  contexts?: string[];
  retrieved?: Array<{ id: string; text: string }>;
  passRate?: number;
  repeats?: number;
}
```

### `AssertionResult`

```ts
{
  name: string;
  passed: boolean;
  message?: string;
  expected?: unknown;
  actual?: unknown;
  score?: number;
  judgeVotes?: boolean[];
}
```

### `Metrics`

```ts
{
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;       // app / target under test
  judgeCostUsd: number;  // eval LLM only (not included in costUsd)
}
```

`summary.totalCostUsd` / `summary.totalJudgeCostUsd` are the run-level sums of those fields. Reporters and the visual runner show **App**, **Judge**, and **Total** (`app + judge`) so CI budgets stay honest — see [CI](/guide/ci#cost-breakdown-in-reports) and [Visual runner](/guide/visual-runner#case-metrics).

### `ToolCall` / `ConversationTurn`

```ts
interface ToolCall {
  name: string;
  arguments: Record<string, unknown>;
  result?: unknown;
}

interface ConversationTurn {
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  toolCalls?: ToolCall[];
  latencyMs?: number;
  images?: AskImage[]; // multimodal user turns
}

interface AskImage {
  url?: string;
  base64?: string;
  mimeType?: string;
}
```

### `TimelineEvent`

```ts
{
  ts: number;
  type:
    | "suite:start"
    | "suite:end"
    | "test:start"
    | "test:end"
    | "step"
    | "assert"
    | "log"
    | "ask" // multimodal ask summary (images not raw base64)
    | "stream:chunk"
    | "tool:call"
    | "tool:result"
    | "suites:reload";
  suite?: string;
  testId?: string;
  testTitle?: string;
  message?: string;
  data?: unknown;
}
```

| Type | `data` (typical) | Source |
|------|------------------|--------|
| `stream:chunk` | `{ index, offsetMs, delta, textLength }` | Streaming HTTP/provider targets |
| `tool:call` | `{ id?, name, arguments }` | Agent / `mockTools` / fn / HTTP tools |
| `tool:result` | `{ id?, name, arguments, result }` | After local tool execution |

The visual runner maps these into the case timeline rail — see [Visual runner](/guide/visual-runner#case-timeline).

`suites:reload` is emitted by `promptrun open` watch mode after rediscovering suite files (`data` includes `generation`, `suiteCount`, `testCount`, `ok`).

## On-disk artifacts

The engine writes:

- `.promptrun/results/{runId}.json`
- `.promptrun/results/latest.json`

## Trace export

Opt-in local file from the run timeline — **not** a live OTLP exporter and **never** a global `TracerProvider`.

```ts
import {
  exportTraceFile,
  buildTraceFile,
  parseTraceFile,
  TraceFileSchema,
  TRACE_SCHEMA_VERSION,
} from "@wizardslabs/promptrun";

await exportTraceFile(result, {
  file: ".promptrun/trace.json",
  format: "promptrun", // or "otlp-json"
  maskPii: true,
});
```

| Format | Shape |
|--------|--------|
| `@wizardslabs/promptrun` | `{ schemaVersion, format, runId, startedAt, finishedAt, status, timeline }` |
| `otlp-json` | Same envelope + `resourceSpans[]` with INTERNAL spans derived from timeline events |

CLI: `promptrun run --trace-file <path> [--trace-format promptrun\|otlp-json]`. Privacy: [opt-in local traces](/guide/privacy#opt-in-local-traces). Offline validator: `examples/support-bot/scripts/validate-trace.mjs`.

## Baseline compare

`compareBaseline(current, baseline, thresholds?)` / `compareToBaselineFile(current, { baselinePath, … })` gate a fresh result against a saved RunResult (pass-rate drop and cost increase). Used by `promptrun run --baseline`. See [CI — Baseline regression gate](/guide/ci#baseline-regression-gate).

## Reporters (`promptrun/reporters`)

```ts
import { writeReports, formatPrComment } from "@wizardslabs/promptrun/reporters";

await writeReports(result, outDir, ["json", "junit", "markdown", "html"]);
const prBody = formatPrComment(result); // sticky PR comment (pass/fail/flaky/cost)
```

| Name | File |
|------|------|
| `json` | `report.json` |
| `junit` | `junit.xml` |
| `markdown` | `report.md` (App / Judge / Total table + per-case costs) |
| `html` | `report.html` (App / Judge / Total cards + columns) |

`formatPrComment(result)` returns sticky Markdown for GitHub PR comments (`promptrun comment-pr` / `actions/promptrun-pr-comment`). See [CI — PR comment reporter](/guide/ci#pr-comment-reporter).

Custom reporters: `registerReporter(name, fn)` from `promptrun`.
