import { describe, expect as vitestExpect, it } from "vitest";
import { expect, AssertionError } from "./expect.js";
import type { TargetResponse } from "../types/target.js";
import { emptyMetrics } from "../engine/metrics.js";
import type { DagOptions } from "./dag.js";

function resp(text: string): TargetResponse {
  return {
    text,
    latencyMs: 10,
    toolCalls: [],
    turns: [{ role: "assistant", content: text }],
    metrics: emptyMetrics({ latencyMs: 10 }),
  };
}

const rubric: DagOptions = {
  name: "Refund policy",
  nodes: [
    {
      id: "eligible",
      ask: "Did the assistant apply the 30-day refund rule?",
      yes: "tone",
      no: { score: 0 },
    },
    {
      id: "tone",
      ask: "Was the reply professional and helpful?",
      yes: { score: 1 },
      no: { score: 0.4 },
    },
  ],
};

describe("DAG rubrics", () => {
  it("scores a reply that applies the refund rule", async () => {
    const result = await expect(
      resp("Refunds are available within 30 days. I can help you start one."),
    ).toFollowDag(rubric);
    vitestExpect(result.score).toBe(1);
    vitestExpect(result.actual).toEqual(
      vitestExpect.arrayContaining([
        vitestExpect.objectContaining({ id: "eligible", answer: "yes" }),
      ]),
    );
  });

  it("stops with score 0 when the refund rule is missing", async () => {
    await vitestExpect(
      expect(resp("Shipping takes three days.")).toFollowDag(rubric),
    ).rejects.toThrow(AssertionError);
  });
});
