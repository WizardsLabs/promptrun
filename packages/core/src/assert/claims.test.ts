import { describe, expect as vitestExpect, it } from "vitest";
import { expect, AssertionError } from "./expect.js";
import { splitClaims } from "./claims.js";
import type { TargetResponse } from "../types/target.js";
import { emptyMetrics } from "../engine/metrics.js";

function resp(text: string, contexts: string[]): TargetResponse {
  return {
    text,
    latencyMs: 10,
    toolCalls: [],
    turns: [{ role: "assistant", content: text }],
    contexts,
    metrics: emptyMetrics({ latencyMs: 10 }),
  };
}

const policy =
  "Refunds are available within thirty days of purchase for unused items when you keep the original receipt.";

describe("claim-level RAG metrics", () => {
  it("splits claims and scores supported claims offline", async () => {
    vitestExpect(splitClaims("Refunds take thirty days. Keep the receipt.")).toEqual([
      "Refunds take thirty days.",
      "Keep the receipt.",
    ]);
    const result = await expect(
      resp("Refunds are available within thirty days. Keep the original receipt.", [
        policy,
      ]),
    ).toBeFaithful({ mode: "claims", threshold: 0.8 });
    vitestExpect(result.score).toBe(1);
  });

  it("fails claims mode when a claim is unsupported", async () => {
    await vitestExpect(
      expect(
        resp("Refunds are available within thirty days. The CEO likes blue.", [
          policy,
        ]),
      ).toBeFaithful({ mode: "claims", threshold: 0.8 }),
    ).rejects.toThrow(AssertionError);
  });

  it("passes noise robustness and answer correctness offline", async () => {
    const response = resp(
      "Refunds are available within thirty days when you keep the original receipt.",
      [policy],
    );
    await expect(response).toBeRobustToNoise({
      irrelevantContext: "The cafeteria serves soup on Tuesdays.",
      threshold: 0.7,
    });
    await expect(response).toHaveAnswerCorrectness(policy, { threshold: 0.5 });
  });
});
