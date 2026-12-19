import { describe, expect as vitestExpect, it } from "vitest";
import { expect, AssertionError } from "./expect.js";
import { toolCallF1 } from "./trajectory.js";
import type { TargetResponse } from "../types/target.js";
import { emptyMetrics } from "../engine/metrics.js";

function resp(): TargetResponse {
  return {
    text: "Your refund is approved.",
    latencyMs: 10,
    toolCalls: [
      { name: "lookup_order", arguments: { id: "4471" } },
      { name: "issue_refund", arguments: { id: "4471" } },
    ],
    turns: [{ role: "assistant", content: "Your refund is approved." }],
    metrics: emptyMetrics({ latencyMs: 10 }),
  };
}

describe("trajectory match and tool schema", () => {
  it("matches a strict reference trajectory", () => {
    expect(resp()).toMatchTrajectory(
      [
        { role: "assistant", toolCalls: [{ name: "lookup_order", arguments: { id: "4471" } }] },
        { role: "assistant", toolCalls: [{ name: "issue_refund", arguments: { id: "4471" } }] },
        { role: "assistant", content: "refund is approved" },
      ],
      { mode: "strict" },
    );
  });

  it("allows unordered and subset modes", () => {
    expect(resp()).toMatchTrajectory(
      [
        { toolCalls: [{ name: "issue_refund" }] },
        { toolCalls: [{ name: "lookup_order" }] },
        { content: "refund is approved" },
      ],
      { mode: "unordered" },
    );
    expect(resp()).toMatchTrajectory(
      [{ toolCalls: [{ name: "lookup_order" }] }],
      { mode: "subset" },
    );
  });

  it("scores tool-call F1 and validates argument schema", () => {
    vitestExpect(toolCallF1(["lookup_order", "issue_refund"], ["lookup_order", "issue_refund"])).toBe(1);
    expect(resp()).toHaveToolCallF1(["lookup_order", "issue_refund"], 1);
    expect(resp()).toCallToolWithSchema("lookup_order", {
      type: "object",
      required: ["id"],
      properties: { id: { type: "string" } },
    });
  });

  it("fails schema check when a required argument is missing", () => {
    const bad = resp();
    bad.toolCalls[0]!.arguments = {};
    vitestExpect(() =>
      expect(bad).toCallToolWithSchema("lookup_order", {
        type: "object",
        required: ["id"],
        properties: { id: { type: "string" } },
      }),
    ).toThrow(AssertionError);
  });
});
