import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RUN_RESULT_SCHEMA_VERSION } from "@promptrun/core";
import { PR_COMMENT_MARKER } from "@promptrun/reporters";
import { commentPrCommand } from "./comment-pr.js";

function writeFixture(dir: string) {
  const result = {
    schemaVersion: RUN_RESULT_SCHEMA_VERSION,
    id: "run_cli_comment_fixture",
    startedAt: "2026-12-18T12:00:00.000Z",
    finishedAt: "2026-12-18T12:00:01.000Z",
    durationMs: 1000,
    status: "passed",
    suites: [],
    summary: {
      total: 2,
      passed: 2,
      failed: 0,
      flaky: 0,
      skipped: 0,
      error: 0,
      totalCostUsd: 0.001,
      totalJudgeCostUsd: 0.0002,
    },
    timeline: [],
  };
  writeFileSync(join(dir, "latest.json"), JSON.stringify(result), "utf8");
}

describe("commentPrCommand", () => {
  it("dry-run formats sticky comment from latest.json without calling gh", async () => {
    const dir = mkdtempSync(join(tmpdir(), "promptrun-comment-"));
    const out = join(dir, "comment.md");
    try {
      writeFixture(dir);
      const res = await commentPrCommand({
        results: dir,
        dryRun: true,
        out,
      });
      expect(res.action).toBe("dry-run");
      expect(res.body.startsWith(PR_COMMENT_MARKER)).toBe(true);
      expect(res.body).toContain("| **Passed** | 2 / 2 |");
      expect(res.body).toContain("| **App cost** | $0.001000 |");
      expect(res.body).toContain("| **Judge cost** | $0.000200 |");
      const written = readFileSync(out, "utf8");
      expect(written).toBe(res.body);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects missing results", async () => {
    await expect(
      commentPrCommand({
        results: join(tmpdir(), "promptrun-missing-results-xyz"),
        dryRun: true,
      }),
    ).rejects.toThrow(/not found|No latest\.json/i);
  });
});
