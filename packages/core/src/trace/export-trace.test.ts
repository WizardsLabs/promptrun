import { describe, it, expect } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  RUN_RESULT_SCHEMA_VERSION,
  type RunResult,
} from "../types/run-result.js";
import {
  TRACE_SCHEMA_VERSION,
  buildTraceFile,
  exportTraceFile,
  parseTraceFile,
  PromptRunTraceSchema,
  OtlpJsonTraceSchema,
} from "./export-trace.js";

function sampleResult(): RunResult {
  return {
    schemaVersion: RUN_RESULT_SCHEMA_VERSION,
    id: "run_test_abc",
    startedAt: "2026-12-18T00:00:00.000Z",
    finishedAt: "2026-12-18T00:00:01.000Z",
    durationMs: 1000,
    status: "passed",
    suites: [],
    summary: {
      total: 1,
      passed: 1,
      failed: 0,
      flaky: 0,
      skipped: 0,
      error: 0,
      totalCostUsd: 0,
      totalJudgeCostUsd: 0,
    },
    timeline: [
      {
        ts: 1_700_000_000_000,
        type: "suite:start",
        suite: "Support",
      },
      {
        ts: 1_700_000_000_100,
        type: "test:start",
        suite: "Support",
        testId: "t1",
        testTitle: "hello",
      },
      {
        ts: 1_700_000_000_200,
        type: "assert",
        suite: "Support",
        testId: "t1",
        testTitle: "hello",
        message: "Contact alice@example.com",
        data: {
          name: "toContain",
          passed: true,
          actual: "Call 555-123-4567",
        },
      },
      {
        ts: 1_700_000_000_300,
        type: "test:end",
        suite: "Support",
        testId: "t1",
        testTitle: "hello",
      },
      {
        ts: 1_700_000_000_400,
        type: "suite:end",
        suite: "Support",
      },
    ],
  };
}

describe("trace export", () => {
  it("builds PromptRun JSON and validates schema", () => {
    const doc = buildTraceFile(sampleResult(), { format: "promptrun" });
    expect(doc.format).toBe("promptrun");
    expect(doc.schemaVersion).toBe(TRACE_SCHEMA_VERSION);
    const parsed = PromptRunTraceSchema.parse(doc);
    expect(parsed.timeline).toHaveLength(5);
    expect(parsed.timeline[2]!.message).toContain("[REDACTED_EMAIL]");
    expect(
      (parsed.timeline[2]!.data as { actual: string }).actual,
    ).toContain("[REDACTED_PHONE]");
  });

  it("builds OTLP-ish JSON without a TracerProvider", () => {
    const doc = buildTraceFile(sampleResult(), { format: "otlp-json" });
    expect(doc.format).toBe("otlp-json");
    const parsed = OtlpJsonTraceSchema.parse(doc);
    const spans = parsed.resourceSpans[0]!.scopeSpans[0]!.spans;
    expect(spans.length).toBe(5);
    expect(spans[0]!.traceId).toHaveLength(32);
    expect(spans[0]!.spanId).toHaveLength(16);
    expect(spans.every((s) => s.kind === 1)).toBe(true);
    // Pure file transform — no global registration APIs involved
    expect(
      typeof (globalThis as { __promptrunTracerProvider?: unknown })
        .__promptrunTracerProvider,
    ).toBe("undefined");
  });

  it("can skip PII masking when asked", () => {
    const doc = buildTraceFile(sampleResult(), {
      format: "promptrun",
      maskPii: false,
    });
    expect(doc.format).toBe("promptrun");
    if (doc.format !== "promptrun") throw new Error("unreachable");
    expect(doc.timeline[2]!.message).toContain("alice@example.com");
  });

  it("writes a file only when exportTraceFile is called (opt-in)", async () => {
    const dir = await mkdtemp(join(tmpdir(), "promptrun-trace-"));
    try {
      const file = join(dir, "nested", "trace.json");
      await exportTraceFile(sampleResult(), {
        file,
        format: "promptrun",
      });
      const raw = JSON.parse(await readFile(file, "utf8"));
      const parsed = parseTraceFile(raw);
      expect(parsed.format).toBe("promptrun");
      expect(parsed.runId).toBe("run_test_abc");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("parseTraceFile rejects invalid payloads", () => {
    expect(() => parseTraceFile({ format: "promptrun" })).toThrow();
  });
});
