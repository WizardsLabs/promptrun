import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { expect as promptExpect } from "../assert/expect.js";
import { target } from "../targets/index.js";
import {
  recordedAdapterResults,
  resetAdapterResults,
  runAdapterCase,
  writeAdapterRunResult,
} from "./session.js";

describe("vitest adapter session", () => {
  it("records PromptRun assertions and writes a RunResult", async () => {
    resetAdapterResults();
    await runAdapterCase("refund", async () => {
      const bot = target.fn({
        handler: () => "Refunds are available within 30 days.",
      });
      const response = await bot.ask("Can I return this?");
      promptExpect(response).toMention("refund");
    });
    expect(recordedAdapterResults()).toHaveLength(1);
    expect(recordedAdapterResults()[0]?.status).toBe("passed");
    const dir = mkdtempSync(join(tmpdir(), "promptrun-adapter-"));
    try {
      const path = writeAdapterRunResult("results", dir);
      const saved = JSON.parse(readFileSync(path, "utf8")) as {
        summary: { passed: number };
      };
      expect(saved.summary.passed).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
      resetAdapterResults();
    }
  });
});
