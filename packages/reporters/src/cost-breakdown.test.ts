import { describe, it, expect } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  RUN_RESULT_SCHEMA_VERSION,
  type RunResult,
} from "@promptrun/core";
import { reportMarkdown } from "./markdown.js";
import { reportHtml } from "./html.js";
import {
  formatCostBreakdownLine,
  summaryCombinedCostUsd,
} from "./cost.js";

/** Fixture shaped like a support-bot run with both app and judge spend. */
function supportBotishResult(): RunResult {
  return {
    schemaVersion: RUN_RESULT_SCHEMA_VERSION,
    id: "run_cost_breakdown_fixture",
    startedAt: "2026-12-18T12:00:00.000Z",
    finishedAt: "2026-12-18T12:00:02.000Z",
    durationMs: 2000,
    status: "passed",
    suites: [
      {
        title: "support",
        durationMs: 1800,
        status: "passed",
        tests: [
          {
            id: "support.refund.policy",
            title: "explains refund policy",
            suite: "support",
            tags: ["smoke"],
            status: "passed",
            durationMs: 900,
            assertions: [
              {
                name: "toContain",
                passed: true,
              },
              {
                name: "toSatisfy",
                passed: true,
                score: 0.9,
              },
            ],
            metrics: {
              latencyMs: 850,
              promptTokens: 120,
              completionTokens: 80,
              totalTokens: 200,
              costUsd: 0.0025,
              judgeCostUsd: 0.0012,
            },
          },
          {
            id: "support.shipping.eta",
            title: "states shipping ETA",
            suite: "support",
            tags: ["smoke"],
            status: "passed",
            durationMs: 700,
            assertions: [{ name: "toMatch", passed: true }],
            metrics: {
              latencyMs: 650,
              promptTokens: 90,
              completionTokens: 40,
              totalTokens: 130,
              costUsd: 0.0015,
              judgeCostUsd: 0,
            },
          },
        ],
      },
    ],
    summary: {
      total: 2,
      passed: 2,
      failed: 0,
      flaky: 0,
      skipped: 0,
      error: 0,
      totalCostUsd: 0.004,
      totalJudgeCostUsd: 0.0012,
    },
    timeline: [],
  };
}

describe("cost breakdown in reporters", () => {
  it("formatCostBreakdownLine separates app, judge, and total", () => {
    const result = supportBotishResult();
    const line = formatCostBreakdownLine(result);
    expect(line).toContain("App $0.004000");
    expect(line).toContain("Judge $0.001200");
    expect(line).toContain("Total $0.005200");
    expect(summaryCombinedCostUsd(result)).toBeCloseTo(0.0052);
  });

  it("markdown report surfaces app vs judge table and per-case costs", () => {
    const dir = mkdtempSync(join(tmpdir(), "promptrun-md-"));
    try {
      const result = supportBotishResult();
      reportMarkdown(result, dir);
      const md = readFileSync(join(dir, "report.md"), "utf8");

      expect(md).toContain("## Cost breakdown");
      expect(md).toMatch(/\| App \(target under test\) \| \$0\.004000 \|/);
      expect(md).toMatch(/\| Judge \(eval LLM\) \| \$0\.001200 \|/);
      expect(md).toContain("**$0.005200**");
      expect(md).toContain("App $0.004000 · Judge $0.001200 · Total $0.005200");
      expect(md).toContain(
        "app $0.002500 · judge $0.001200",
      );
      expect(md).toContain("app $0.001500 · judge $0.000000");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("html report surfaces app/judge cards and per-case columns", () => {
    const dir = mkdtempSync(join(tmpdir(), "promptrun-html-"));
    try {
      const result = supportBotishResult();
      reportHtml(result, dir);
      const html = readFileSync(join(dir, "report.html"), "utf8");

      expect(html).toContain('aria-label="Cost breakdown"');
      expect(html).toContain("<dt>App cost</dt>");
      expect(html).toContain("<dt>Judge cost</dt>");
      expect(html).toContain("<dd>$0.004000</dd>");
      expect(html).toContain("<dd>$0.001200</dd>");
      expect(html).toContain("<dd>$0.005200</dd>");
      expect(html).toContain("App $</th>");
      expect(html).toContain("Judge $</th>");
      expect(html).toContain("$0.002500");
      expect(html).toContain("$0.001200");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
