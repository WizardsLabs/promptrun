import { z } from "zod";

/** Stable schema version for RunResult JSON. */
export const RUN_RESULT_SCHEMA_VERSION = "1.0.0" as const;

export type RunStatus = "passed" | "failed" | "flaky" | "skipped" | "error";

export interface Metrics {
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
  judgeCostUsd: number;
}

export interface ToolCall {
  /** Provider tool_call id when present (links assistant ↔ tool turns). */
  id?: string;
  name: string;
  arguments: Record<string, unknown>;
  result?: unknown;
}

/** Retrieved document/chunk for RAG (optional id for citation). */
export interface RetrievedChunk {
  id: string;
  text: string;
}

/**
 * Multimodal image input for `ask` (provider / http).
 * Provide `url` and/or `base64` (with optional `mimeType`, default `image/png`).
 */
export interface AskImage {
  url?: string;
  base64?: string;
  /** MIME type for base64 payloads (default `image/png`). */
  mimeType?: string;
}

/**
 * Audio clip for `ask` (provider / http).
 * Provide `url` and/or `base64` (with optional `mimeType`, default `audio/wav`).
 * Run results store a summary of the clip, not the raw bytes.
 */
export interface AskAudio {
  url?: string;
  base64?: string;
  /** MIME type for base64 payloads (default `audio/wav`). */
  mimeType?: string;
}

/** Timeline-safe audio summary. Raw base64 is not stored. */
export interface AskAudioSummary {
  kind: "url" | "base64" | "empty";
  url?: string;
  mimeType?: string;
  byteLength?: number;
}

export interface ConversationTurn {
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  toolCalls?: ToolCall[];
  latencyMs?: number;
  /** Images attached to this user turn (multimodal). */
  images?: AskImage[];
  /** Audio summaries attached to this user turn (no raw bytes). */
  audio?: AskAudioSummary[];
  /** Spoken-turn transcript when the ask included audio. */
  transcript?: string;
}

export interface AssertionResult {
  name: string;
  passed: boolean;
  message?: string;
  expected?: unknown;
  actual?: unknown;
  score?: number;
  judgeVotes?: boolean[];
}

export interface TimelineEvent {
  ts: number;
  type:
    | "suite:start"
    | "suite:end"
    | "test:start"
    | "test:end"
    | "step"
    | "assert"
    | "log"
    /** Multimodal / ask input recorded by targets (images summarized, not raw base64). */
    | "ask"
    /** Streaming delta for runner-ui (`index`, `offsetMs`, `delta`, `textLength`). */
    | "stream:chunk"
    /** Tool invocation (name + arguments) before / without local execution. */
    | "tool:call"
    /** Tool execution result (name + arguments + result). */
    | "tool:result"
    /** Watch mode: suite files changed and the catalog was rediscovered. */
    | "suites:reload";
  suite?: string;
  testId?: string;
  testTitle?: string;
  message?: string;
  data?: unknown;
}

export interface TestResult {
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
  /** RAG contexts from the last TargetResponse (optional; additive in 1.0.0). */
  contexts?: string[];
  /** RAG retrieved chunks from the last TargetResponse (optional; additive in 1.0.0). */
  retrieved?: RetrievedChunk[];
  passRate?: number;
  repeats?: number;
}

export interface SuiteResult {
  title: string;
  tests: TestResult[];
  durationMs: number;
  status: RunStatus;
}

export interface RunResult {
  schemaVersion: typeof RUN_RESULT_SCHEMA_VERSION;
  id: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  status: RunStatus;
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

const MetricsSchema = z.object({
  latencyMs: z.number(),
  promptTokens: z.number(),
  completionTokens: z.number(),
  totalTokens: z.number(),
  costUsd: z.number(),
  judgeCostUsd: z.number(),
});

const ToolCallSchema = z.object({
  id: z.string().optional(),
  name: z.string(),
  arguments: z.record(z.unknown()),
  result: z.unknown().optional(),
});

const AskImageSchema = z.object({
  url: z.string().optional(),
  base64: z.string().optional(),
  mimeType: z.string().optional(),
});

const AskAudioSummarySchema = z.object({
  kind: z.enum(["url", "base64", "empty"]),
  url: z.string().optional(),
  mimeType: z.string().optional(),
  byteLength: z.number().optional(),
});

const ConversationTurnSchema = z.object({
  role: z.enum(["user", "assistant", "system", "tool"]),
  content: z.string(),
  toolCalls: z.array(ToolCallSchema).optional(),
  latencyMs: z.number().optional(),
  images: z.array(AskImageSchema).optional(),
  audio: z.array(AskAudioSummarySchema).optional(),
  transcript: z.string().optional(),
});

const AssertionResultSchema = z.object({
  name: z.string(),
  passed: z.boolean(),
  message: z.string().optional(),
  expected: z.unknown().optional(),
  actual: z.unknown().optional(),
  score: z.number().optional(),
  judgeVotes: z.array(z.boolean()).optional(),
});

const TimelineEventSchema = z.object({
  ts: z.number(),
  type: z.enum([
    "suite:start",
    "suite:end",
    "test:start",
    "test:end",
    "step",
    "assert",
    "log",
    "ask",
    "stream:chunk",
    "tool:call",
    "tool:result",
    "suites:reload",
  ]),
  suite: z.string().optional(),
  testId: z.string().optional(),
  testTitle: z.string().optional(),
  message: z.string().optional(),
  data: z.unknown().optional(),
});

const RetrievedChunkSchema = z.object({
  id: z.string(),
  text: z.string(),
});

const TestResultSchema = z.object({
  id: z.string(),
  title: z.string(),
  suite: z.string(),
  tags: z.array(z.string()),
  status: z.enum(["passed", "failed", "flaky", "skipped", "error"]),
  durationMs: z.number(),
  assertions: z.array(AssertionResultSchema),
  metrics: MetricsSchema,
  error: z.string().optional(),
  turns: z.array(ConversationTurnSchema).optional(),
  contexts: z.array(z.string()).optional(),
  retrieved: z.array(RetrievedChunkSchema).optional(),
  passRate: z.number().optional(),
  repeats: z.number().optional(),
});

const SuiteResultSchema = z.object({
  title: z.string(),
  tests: z.array(TestResultSchema),
  durationMs: z.number(),
  status: z.enum(["passed", "failed", "flaky", "skipped", "error"]),
});

export const RunResultSchema = z.object({
  schemaVersion: z.literal(RUN_RESULT_SCHEMA_VERSION),
  id: z.string(),
  startedAt: z.string(),
  finishedAt: z.string(),
  durationMs: z.number(),
  status: z.enum(["passed", "failed", "flaky", "skipped", "error"]),
  suites: z.array(SuiteResultSchema),
  summary: z.object({
    total: z.number(),
    passed: z.number(),
    failed: z.number(),
    flaky: z.number(),
    skipped: z.number(),
    error: z.number(),
    totalCostUsd: z.number(),
    totalJudgeCostUsd: z.number(),
  }),
  timeline: z.array(TimelineEventSchema),
  config: z
    .object({
      testDir: z.string().optional(),
      tags: z.array(z.string()).optional(),
      repeat: z.number().optional(),
      record: z.boolean().optional(),
    })
    .optional(),
});
