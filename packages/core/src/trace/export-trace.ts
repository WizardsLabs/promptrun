import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import { maskPII } from "../engine/pii.js";
import type { RunResult, TimelineEvent } from "../types/run-result.js";

/** Trace file schema version (independent of RunResult). */
export const TRACE_SCHEMA_VERSION = "1.0.0" as const;

export type TraceFormat = "promptrun" | "otlp-json";

export interface TraceExportOptions {
  /** Destination path (created including parents). */
  file: string;
  /** `promptrun` (default) or file-only OTLP-shaped JSON. */
  format?: TraceFormat;
  /**
   * Mask emails/phones/etc. in timeline strings before writing.
   * Defaults to `true`.
   */
  maskPii?: boolean;
}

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

const OtlpAnyValueSchema = z.object({
  stringValue: z.string().optional(),
  intValue: z.union([z.string(), z.number()]).optional(),
  boolValue: z.boolean().optional(),
  doubleValue: z.number().optional(),
});

const OtlpKeyValueSchema = z.object({
  key: z.string(),
  value: OtlpAnyValueSchema,
});

const OtlpSpanSchema = z.object({
  traceId: z.string(),
  spanId: z.string(),
  parentSpanId: z.string().optional(),
  name: z.string(),
  kind: z.number(),
  startTimeUnixNano: z.string(),
  endTimeUnixNano: z.string(),
  attributes: z.array(OtlpKeyValueSchema).optional(),
  status: z
    .object({
      code: z.number(),
      message: z.string().optional(),
    })
    .optional(),
});

/** PromptRun JSON envelope — local file only, no network. */
export const PromptRunTraceSchema = z.object({
  schemaVersion: z.literal(TRACE_SCHEMA_VERSION),
  format: z.literal("promptrun"),
  runId: z.string(),
  startedAt: z.string(),
  finishedAt: z.string(),
  status: z.enum(["passed", "failed", "flaky", "skipped", "error"]),
  timeline: z.array(TimelineEventSchema),
});

/** OTLP-ish JSON envelope — file-shaped spans, never a live exporter. */
export const OtlpJsonTraceSchema = z.object({
  schemaVersion: z.literal(TRACE_SCHEMA_VERSION),
  format: z.literal("otlp-json"),
  runId: z.string(),
  startedAt: z.string(),
  finishedAt: z.string(),
  status: z.enum(["passed", "failed", "flaky", "skipped", "error"]),
  resourceSpans: z.array(
    z.object({
      resource: z.object({
        attributes: z.array(OtlpKeyValueSchema),
      }),
      scopeSpans: z.array(
        z.object({
          scope: z.object({
            name: z.string(),
            version: z.string().optional(),
          }),
          spans: z.array(OtlpSpanSchema),
        }),
      ),
    }),
  ),
});

export const TraceFileSchema = z.discriminatedUnion("format", [
  PromptRunTraceSchema,
  OtlpJsonTraceSchema,
]);

export type PromptRunTrace = z.infer<typeof PromptRunTraceSchema>;
export type OtlpJsonTrace = z.infer<typeof OtlpJsonTraceSchema>;
export type TraceFile = z.infer<typeof TraceFileSchema>;

/**
 * Build a trace document from a RunResult.
 *
 * Never registers a global TracerProvider / OpenTelemetry SDK — this is a
 * pure JSON transform for opt-in local files only.
 */
export function buildTraceFile(
  result: RunResult,
  opts: { format?: TraceFormat; maskPii?: boolean } = {},
): TraceFile {
  const format = opts.format ?? "promptrun";
  const mask = opts.maskPii !== false;
  const timeline = mask
    ? result.timeline.map(maskTimelineEvent)
    : result.timeline;

  if (format === "otlp-json") {
    return {
      schemaVersion: TRACE_SCHEMA_VERSION,
      format: "otlp-json",
      runId: result.id,
      startedAt: result.startedAt,
      finishedAt: result.finishedAt,
      status: result.status,
      resourceSpans: [
        {
          resource: {
            attributes: [
              attrString("service.name", "promptrun"),
              attrString("promptrun.run.id", result.id),
              attrString("promptrun.run.status", result.status),
            ],
          },
          scopeSpans: [
            {
              scope: { name: "promptrun", version: TRACE_SCHEMA_VERSION },
              spans: timelineToOtlpSpans(timeline, result.id),
            },
          ],
        },
      ],
    };
  }

  return {
    schemaVersion: TRACE_SCHEMA_VERSION,
    format: "promptrun",
    runId: result.id,
    startedAt: result.startedAt,
    finishedAt: result.finishedAt,
    status: result.status,
    timeline,
  };
}

/**
 * Write an opt-in local trace file. No network I/O.
 *
 * Does **not** install or register any OpenTelemetry TracerProvider.
 */
export async function exportTraceFile(
  result: RunResult,
  opts: TraceExportOptions,
): Promise<TraceFile> {
  if (!opts.file) {
    throw new Error("exportTraceFile: opts.file is required (opt-in only)");
  }
  const doc = buildTraceFile(result, {
    format: opts.format,
    maskPii: opts.maskPii,
  });
  await mkdir(dirname(opts.file), { recursive: true });
  await writeFile(opts.file, `${JSON.stringify(doc, null, 2)}\n`, "utf8");
  return doc;
}

/** Validate a parsed JSON value as a PromptRun trace file. */
export function parseTraceFile(value: unknown): TraceFile {
  return TraceFileSchema.parse(value);
}

function maskTimelineEvent(event: TimelineEvent): TimelineEvent {
  return {
    ...event,
    message: event.message !== undefined ? maskPII(event.message) : undefined,
    suite: event.suite !== undefined ? maskPII(event.suite) : undefined,
    testTitle:
      event.testTitle !== undefined ? maskPII(event.testTitle) : undefined,
    data: event.data !== undefined ? maskDeep(event.data) : undefined,
  };
}

function maskDeep(value: unknown): unknown {
  if (typeof value === "string") return maskPII(value);
  if (Array.isArray(value)) return value.map(maskDeep);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = maskDeep(v);
    }
    return out;
  }
  return value;
}

function attrString(key: string, stringValue: string) {
  return { key, value: { stringValue } };
}

function attrInt(key: string, intValue: number) {
  return { key, value: { intValue: String(intValue) } };
}

/** Hex ids compatible with OTLP JSON (32-char trace, 16-char span). */
function hexId(seed: string, bytes: number): string {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  let out = "";
  let x = h;
  while (out.length < bytes * 2) {
    x = Math.imul(x ^ (x >>> 16), 2246822507) >>> 0;
    x = Math.imul(x ^ (x >>> 13), 3266489909) >>> 0;
    out += (x >>> 0).toString(16).padStart(8, "0");
  }
  return out.slice(0, bytes * 2);
}

function msToUnixNano(ms: number): string {
  // Prefer AbsoluteTime if ts looks like epoch ms; else treat as relative offset.
  const epochMs = ms > 1e12 ? ms : ms;
  return String(BigInt(Math.trunc(epochMs)) * 1_000_000n);
}

function timelineToOtlpSpans(
  timeline: TimelineEvent[],
  runId: string,
): Array<z.infer<typeof OtlpSpanSchema>> {
  const traceId = hexId(`trace:${runId}`, 16);
  const suiteSpanIds = new Map<string, string>();
  const testSpanIds = new Map<string, string>();
  const spans: Array<z.infer<typeof OtlpSpanSchema>> = [];

  for (let i = 0; i < timeline.length; i++) {
    const ev = timeline[i]!;
    const spanId = hexId(`span:${runId}:${i}:${ev.type}`, 8);
    let parentSpanId: string | undefined;

    if (ev.type === "suite:start" && ev.suite) {
      suiteSpanIds.set(ev.suite, spanId);
    } else if (ev.type === "test:start" && ev.testId) {
      testSpanIds.set(ev.testId, spanId);
      if (ev.suite) parentSpanId = suiteSpanIds.get(ev.suite);
    } else if (ev.testId) {
      parentSpanId = testSpanIds.get(ev.testId) ?? suiteSpanIds.get(ev.suite ?? "");
    } else if (ev.suite) {
      parentSpanId = suiteSpanIds.get(ev.suite);
    }

    const name =
      ev.message?.trim() ||
      (ev.testTitle ? `${ev.type}:${ev.testTitle}` : ev.type);

    const attributes = [
      attrString("promptrun.event.type", ev.type),
      ...(ev.suite ? [attrString("promptrun.suite", ev.suite)] : []),
      ...(ev.testId ? [attrString("promptrun.test.id", ev.testId)] : []),
      ...(ev.testTitle
        ? [attrString("promptrun.test.title", ev.testTitle)]
        : []),
      attrInt("promptrun.event.index", i),
    ];

    const start = msToUnixNano(ev.ts);
    spans.push({
      traceId,
      spanId,
      ...(parentSpanId ? { parentSpanId } : {}),
      name,
      kind: 1, // SPAN_KIND_INTERNAL
      startTimeUnixNano: start,
      endTimeUnixNano: start,
      attributes,
      status: { code: 0 },
    });
  }

  return spans;
}
