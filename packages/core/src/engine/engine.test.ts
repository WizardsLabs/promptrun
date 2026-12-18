import { describe, it, expect } from "vitest";
import { stableTestId } from "./ids.js";
import { containsPII, maskPII } from "./pii.js";
import { estimateTokens, estimateCostUsd, mergeMetrics, emptyMetrics } from "./metrics.js";
import { mockJudgeScore } from "../judge/mock.js";
import { cosineSimilarity, mockEmbed } from "../judge/embeddings.js";
import { RunResultSchema, RUN_RESULT_SCHEMA_VERSION } from "../types/run-result.js";

describe("engine basics", () => {
  it("stableTestId is deterministic", () => {
    expect(stableTestId("A", "B")).toBe(stableTestId("A", "B"));
    expect(stableTestId("A", "B")).not.toBe(stableTestId("A", "C"));
  });

  it("PII detection and masking", () => {
    const text = "Contact alice@example.com or 555-123-4567";
    expect(containsPII(text)).toBe(true);
    const masked = maskPII(text);
    expect(masked).toContain("[REDACTED_EMAIL]");
    expect(masked).toContain("[REDACTED_PHONE]");
  });

  it("metrics helpers", () => {
    expect(estimateTokens("abcd")).toBe(1);
    expect(estimateCostUsd("gpt-4o-mini", 1_000_000, 0)).toBeCloseTo(0.15);
    const m = mergeMetrics(
      emptyMetrics({ costUsd: 0.1 }),
      emptyMetrics({ costUsd: 0.2, judgeCostUsd: 0.05 }),
    );
    expect(m.costUsd).toBeCloseTo(0.3);
    expect(m.judgeCostUsd).toBeCloseTo(0.05);
  });

  it("mock judge is deterministic", () => {
    const a = mockJudgeScore("refund policy", "refund");
    const b = mockJudgeScore("refund policy", "refund");
    expect(a).toBe(b);
    expect(a).toBeGreaterThan(0.4);
  });

  it("mock embeddings cosine", () => {
    const e1 = mockEmbed("hello world");
    const e2 = mockEmbed("hello world");
    expect(cosineSimilarity(e1, e2)).toBeCloseTo(1, 5);
  });

  it("RunResult schema version", () => {
    expect(RUN_RESULT_SCHEMA_VERSION).toBe("1.0.0");
    const parsed = RunResultSchema.safeParse({
      schemaVersion: "1.0.0",
      id: "run-1",
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      durationMs: 1,
      status: "passed",
      suites: [],
      summary: {
        total: 0,
        passed: 0,
        failed: 0,
        flaky: 0,
        skipped: 0,
        error: 0,
        totalCostUsd: 0,
        totalJudgeCostUsd: 0,
      },
      timeline: [],
    });
    expect(parsed.success).toBe(true);
  });
});
