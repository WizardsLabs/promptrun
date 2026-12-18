import { describe, it, expect } from "vitest";
import {
  RUN_RESULT_SCHEMA_VERSION,
  type RunResult,
} from "@promptrun/core";
import { formatPrComment, PR_COMMENT_MARKER } from "./pr-comment.js";

function fixture(overrides?: Partial<RunResult>): RunResult {
  const base: RunResult = {
    schemaVersion: RUN_RESULT_SCHEMA_VERSION,
    id: "run_pr_comment_fixture",
    startedAt: "2026-12-18T12:00:00.000Z",
    finishedAt: "2026-12-18T12:00:03.000Z",
    durationMs: 3000,
    status: "failed",
    suites: [
      {
        title: "support",
        durationMs: 2800,
        status: "failed",
        tests: [
          {
            id: "support.refund",
            title: "explains refund policy",
            suite: "support",
            tags: ["smoke"],
            status: "passed",
            durationMs: 900,
            assertions: [{ name: "toContain", passed: true }],
            metrics: {
              latencyMs: 800,
              promptTokens: 100,
              completionTokens: 50,
              totalTokens: 150,
              costUsd: 0.002,
              judgeCostUsd: 0.001,
            },
          },
          {
            id: "support.shipping",
            title: "states shipping ETA",
            suite: "support",
            tags: ["smoke"],
            status: "flaky",
            durationMs: 1000,
            passRate: 0.5,
            repeats: 2,
            assertions: [{ name: "toMatch", passed: false, message: "no date" }],
            metrics: {
              latencyMs: 900,
              promptTokens: 80,
              completionTokens: 40,
              totalTokens: 120,
              costUsd: 0.0015,
              judgeCostUsd: 0,
            },
          },
          {
            id: "support.returns",
            title: "handles returns",
            suite: "support",
            tags: ["smoke"],
            status: "failed",
            durationMs: 800,
            assertions: [
              {
                name: "toSatisfy",
                passed: false,
                message: "tone was curt",
              },
            ],
            metrics: {
              latencyMs: 700,
              promptTokens: 90,
              completionTokens: 30,
              totalTokens: 120,
              costUsd: 0.001,
              judgeCostUsd: 0.0005,
            },
          },
        ],
      },
    ],
    summary: {
      total: 3,
      passed: 1,
      failed: 1,
      flaky: 1,
      skipped: 0,
      error: 0,
      totalCostUsd: 0.0045,
      totalJudgeCostUsd: 0.0015,
    },
    timeline: [],
  };
  return { ...base, ...overrides };
}

describe("formatPrComment", () => {
  it("includes sticky marker and pass/fail/flaky/cost summary", () => {
    const md = formatPrComment(fixture());
    expect(md.startsWith(PR_COMMENT_MARKER)).toBe(true);
    expect(md).toContain("**Status**");
    expect(md).toContain("`failed`");
    expect(md).toContain("| **Passed** | 1 / 3 |");
    expect(md).toContain("| **Failed** | 1 |");
    expect(md).toContain("| **Flaky** | 1 |");
    expect(md).toContain("| **App cost** | $0.004500 |");
    expect(md).toContain("| **Judge cost** | $0.001500 |");
    expect(md).toContain("| **Total cost** | $0.006000 |");
    expect(md).toContain("App $0.004500 · Judge $0.001500 · Total $0.006000");
  });

  it("lists failed and flaky cases with assertion messages", () => {
    const md = formatPrComment(fixture());
    expect(md).toContain("### Failures & flaky");
    expect(md).toContain("states shipping ETA");
    expect(md).toContain("handles returns");
    expect(md).toContain("`toSatisfy`: tone was curt");
    expect(md).not.toContain("explains refund policy");
  });

  it("omits detail section when all passed", () => {
    const md = formatPrComment(
      fixture({
        status: "passed",
        suites: [
          {
            title: "ok",
            durationMs: 100,
            status: "passed",
            tests: [
              {
                id: "ok.1",
                title: "green",
                suite: "ok",
                tags: [],
                status: "passed",
                durationMs: 50,
                assertions: [],
                metrics: {
                  latencyMs: 40,
                  promptTokens: 1,
                  completionTokens: 1,
                  totalTokens: 2,
                  costUsd: 0,
                  judgeCostUsd: 0,
                },
              },
            ],
          },
        ],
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
      }),
    );
    expect(md).toContain("`passed`");
    expect(md).not.toContain("### Failures & flaky");
  });
});
