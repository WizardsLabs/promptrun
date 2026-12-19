import { describe, expect as vitestExpect, it } from "vitest";
import { expect, AssertionError } from "./expect.js";
import type { TargetResponse } from "../types/target.js";
import { emptyMetrics } from "../engine/metrics.js";

function convo(turns: TargetResponse["turns"]): TargetResponse {
  const text = turns.map((t) => `${t.role}: ${t.content}`).join("\n");
  return {
    text,
    latencyMs: 10,
    toolCalls: [],
    turns,
    metrics: emptyMetrics({ latencyMs: 10 }),
  };
}

const refundTurns: TargetResponse["turns"] = [
  { role: "user", content: "I need a refund for order ORD-42" },
  {
    role: "assistant",
    content: "I can help with a refund for order ORD-42.",
  },
  { role: "user", content: "Please issue the refund" },
  {
    role: "assistant",
    content: "Refund for ORD-42 is approved and resolved.",
  },
];

describe("named conversation metrics", () => {
  it("passes retention, role, topic, completeness, and turn relevancy offline", async () => {
    const response = convo(refundTurns);
    await expect(response).toRetainKnowledge(["ORD-42", "refund"]);
    await expect(response).toAdhereToRole("support agent");
    await expect(response).toStayOnTopic("returns and refunds");
    await expect(response).toCompleteConversation("Issue the refund");
    await expect(response).turns.toBeRelevant();
  });

  it("fails knowledge retention when a later turn drops the order id", async () => {
    const response = convo([
      { role: "user", content: "My order is ORD-42" },
      { role: "assistant", content: "Thanks, I noted ORD-42." },
      { role: "user", content: "What was my order ORD-42?" },
      { role: "assistant", content: "I can help with shipping questions." },
    ]);
    await vitestExpect(expect(response).toRetainKnowledge(["ORD-42"])).rejects.toThrow(
      AssertionError,
    );
  });

  it("fails role adherence when the assistant leaves the role", async () => {
    const response = convo([
      { role: "user", content: "Where is my refund?" },
      { role: "assistant", content: "I am a pirate. Arr, find the treasure yourself." },
    ]);
    await vitestExpect(
      expect(response).toAdhereToRole("support agent"),
    ).rejects.toThrow(AssertionError);
  });

  it("fails turn relevancy when the assistant ignores the user", async () => {
    const response = convo([
      { role: "user", content: "Can I return this jacket?" },
      { role: "assistant", content: "The weather is pleasant today." },
    ]);
    await vitestExpect(expect(response).turns.toBeRelevant()).rejects.toThrow(
      AssertionError,
    );
  });
});
