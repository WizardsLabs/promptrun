import { describe, it, expect, vi, afterEach } from "vitest";
import { stableTestId } from "./ids.js";
import { containsPII, maskPII } from "./pii.js";
import {
  estimateTokens,
  estimateCostUsd,
  mergeMetrics,
  emptyMetrics,
  mergePriceTable,
  setActivePriceTable,
  PRICE_TABLE,
} from "./metrics.js";
import { defineConfig } from "../config/define-config.js";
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

  describe("configurable price table", () => {
    afterEach(() => {
      setActivePriceTable(null);
      vi.restoreAllMocks();
    });

    it("mergePriceTable overlays overrides on PRICE_TABLE", () => {
      const merged = mergePriceTable({
        "gpt-4o-mini": { prompt: 1, completion: 2 },
        "acme-xl": { prompt: 10, completion: 30 },
      });
      expect(merged["gpt-4o-mini"]).toEqual({ prompt: 1, completion: 2 });
      expect(merged["acme-xl"]).toEqual({ prompt: 10, completion: 30 });
      expect(merged["gpt-4o"]).toEqual(PRICE_TABLE["gpt-4o"]);
    });

    it("defineConfig merges prices over PRICE_TABLE", () => {
      const cfg = defineConfig({
        prices: {
          "acme-xl": { prompt: 10, completion: 30 },
          "gpt-4o-mini": { prompt: 0.05, completion: 0.2 },
        },
      });
      expect(cfg.prices?.["acme-xl"]).toEqual({ prompt: 10, completion: 30 });
      expect(cfg.prices?.["gpt-4o-mini"]).toEqual({ prompt: 0.05, completion: 0.2 });
      expect(cfg.prices?.["gpt-4o"]).toEqual(PRICE_TABLE["gpt-4o"]);
      expect(estimateCostUsd("acme-xl", 1_000_000, 0, cfg.prices)).toBeCloseTo(10);
      expect(estimateCostUsd("gpt-4o-mini", 1_000_000, 0, cfg.prices)).toBeCloseTo(0.05);
    });

    it("estimateCostUsd uses active table from setActivePriceTable", () => {
      setActivePriceTable(
        mergePriceTable({ "acme-xl": { prompt: 5, completion: 15 } }),
      );
      expect(estimateCostUsd("acme-xl", 1_000_000, 0)).toBeCloseTo(5);
    });

    it("warns once on unknown models then uses default", () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const cost = estimateCostUsd("totally-unknown-model-xyz", 1_000_000, 0);
      expect(cost).toBeCloseTo(PRICE_TABLE.default!.prompt);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]![0]).toMatch(/Unknown model/);
      // second call for same model is silent
      estimateCostUsd("totally-unknown-model-xyz", 1_000_000, 0);
      expect(warn).toHaveBeenCalledTimes(1);
    });

    it("does not warn for known models including fn/http/mock", () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      estimateCostUsd("gpt-4o-mini", 100, 100);
      estimateCostUsd("fn", 100, 100);
      estimateCostUsd("http", 100, 100);
      estimateCostUsd("mock", 100, 100);
      expect(warn).not.toHaveBeenCalled();
    });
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
