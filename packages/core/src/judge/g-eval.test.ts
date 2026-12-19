import { afterEach, describe, expect, it, vi } from "vitest";
import { buildJudgePrompt, gEval, judge } from "./index.js";
import { expect as assertExpect, AssertionError } from "../assert/expect.js";
import type { TargetResponse } from "../types/target.js";
import { emptyMetrics } from "../engine/metrics.js";
import { setCurrentContext } from "../engine/context.js";

function resp(text: string, extra?: Partial<TargetResponse>): TargetResponse {
  return {
    text,
    latencyMs: 10,
    toolCalls: [],
    turns: [
      { role: "user", content: "Can I return this?" },
      { role: "assistant", content: text },
    ],
    metrics: emptyMetrics({ latencyMs: 10 }),
    ...extra,
  };
}

describe("judge fields and fail-closed", () => {
  afterEach(() => {
    setCurrentContext(null);
    vi.unstubAllGlobals();
  });

  it("buildJudgePrompt includes input and expected", () => {
    const prompt = buildJudgePrompt("30 days", "Matches policy", {
      input: "Can I return this?",
      expected: "Refunds within 30 days",
    });
    expect(prompt).toContain("INPUT:");
    expect(prompt).toContain("Can I return this?");
    expect(prompt).toContain("EXPECTED:");
    expect(prompt).toContain("Refunds within 30 days");
  });

  it("mock judge still passes offline", async () => {
    const result = await judge(
      "Refunds are available within 30 days with a receipt.",
      "Mentions refund window",
      { provider: "mock" },
      { input: "Can I return this?", expected: "30 days" },
    );
    expect(result.passed).toBe(true);
    expect(result.costUsd).toBe(0);
  });

  it("live provider fails closed when the API key is missing", async () => {
    const result = await judge("hello", "is polite", {
      provider: "openai",
      failOnFallback: true,
    });
    expect(result.passed).toBe(false);
    expect(result.fallbackFailed).toBe(true);
    expect(result.rationale).toMatch(/failed closed/);
  });

  it("failOnFallback false restores mock fallback", async () => {
    const result = await judge(
      "Refunds are available within 30 days.",
      "Mentions refund",
      { provider: "openai", failOnFallback: false },
    );
    expect(result.rationale).toMatch(/mock fallback/);
  });

  it("live HTTP error fails closed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })),
    );
    const result = await judge("hello", "polite", {
      provider: "openai",
      apiKey: "sk-test",
    });
    expect(result.passed).toBe(false);
    expect(result.rationale).toMatch(/HTTP 503/);
  });
});

describe("G-Eval", () => {
  afterEach(() => setCurrentContext(null));

  it("mock G-Eval scores a grounded refund answer", async () => {
    const result = await gEval(
      "Refunds are available within 30 days with a receipt.",
      {
        name: "Correctness",
        criteria: "The answer is factually consistent with the expected output.",
        evaluationSteps: [
          "Check whether any fact contradicts the expected output",
          "Penalize omitted required detail",
        ],
        input: "Can I return this?",
        expected: "Refunds within 30 days with a receipt.",
        threshold: 0.7,
      },
      { provider: "mock" },
    );
    expect(result.passed).toBe(true);
    expect(result.score).toBeGreaterThanOrEqual(0.7);
    expect(result.steps).toHaveLength(2);
  });

  it("toGEval records a passing assertion with the mock judge", async () => {
    setCurrentContext({
      suite: "s",
      title: "t",
      testId: "id",
      tags: [],
      assertions: [],
      judgeConfig: { provider: "mock" },
      judgeCostUsd: 0,
      timeline: [],
      steps: [],
    });
    const result = await assertExpect(
      resp("Refunds are available within 30 days with a receipt."),
    ).toGEval({
      name: "Correctness",
      criteria: "The answer is factually consistent with the expected output.",
      expected: "Refunds within 30 days with a receipt.",
      threshold: 0.6,
    });
    expect(result.passed).toBe(true);
    expect(result.name).toBe("toGEval");
  });

  it("toGEval fails when the answer contradicts the expected output", async () => {
    setCurrentContext({
      suite: "s",
      title: "t",
      testId: "id",
      tags: [],
      assertions: [],
      judgeConfig: { provider: "mock" },
      judgeCostUsd: 0,
      timeline: [],
      steps: [],
    });
    await expect(
      assertExpect(resp("We do not offer refunds.")).toGEval({
        name: "Correctness",
        criteria: "The answer matches the refund policy.",
        expected: "Refunds within 30 days with a receipt.",
        threshold: 0.85,
      }),
    ).rejects.toBeInstanceOf(AssertionError);
  });
});
