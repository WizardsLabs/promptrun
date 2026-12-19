import { describe, expect as vitestExpect, it } from "vitest";
import { expect, AssertionError } from "./expect.js";
import { levenshtein, mockFactualityLabel, rougeL } from "./reference.js";
import type { TargetResponse } from "../types/target.js";
import { emptyMetrics } from "../engine/metrics.js";

function resp(text: string): TargetResponse {
  return {
    text,
    latencyMs: 10,
    toolCalls: [],
    turns: [{ role: "assistant", content: text }],
    metrics: emptyMetrics({ latencyMs: 10 }),
  };
}

describe("reference graders", () => {
  it("matches case-insensitively and by prefix", () => {
    expect(resp("Refund approved")).toEqualIgnoringCase("refund approved");
    expect(resp("Refund approved")).toStartWith("Refund");
  });

  it("scores ROUGE-L and Levenshtein against a reference", () => {
    vitestExpect(rougeL("refunds within 30 days", "refunds within 30 days")).toBe(1);
    vitestExpect(levenshtein("30 days", "30 day")).toBe(1);
    expect(resp("Refunds within 30 days.")).toHaveRougeL("Refunds within 30 days.", 0.9);
    expect(resp("30 days")).toHaveLevenshteinAtMost("30 day", 1);
  });

  it("labels a consistent answer as factual offline", async () => {
    const graded = mockFactualityLabel(
      "Refunds are available within 30 days with a receipt.",
      "Refunds are available within 30 days with a receipt.",
    );
    vitestExpect(graded.label).toBe("C");
    await expect(
      resp("Refunds are available within 30 days with a receipt."),
    ).toBeFactual("Refunds are available within 30 days with a receipt.");
    await expect(resp("Refunds are available within 30 days with a receipt.")).toPassClosedQA({
      input: "What is the refund window?",
      expected: "30 days with a receipt",
    });
  });

  it("fails factuality when the answer contradicts the reference", async () => {
    await vitestExpect(
      expect(resp("No refund is available.")).toBeFactual(
        "Refunds are available within 30 days with a receipt.",
      ),
    ).rejects.toThrow(AssertionError);
  });
});
