import { suite, test, expect, target } from "@promptrun/core";

const agent = target.agent({
  name: "support-agent",
  tools: [
    {
      name: "lookup_order",
      description: "Look up an order by id",
      parameters: {
        type: "object",
        properties: { orderId: { type: "string" } },
        required: ["orderId"],
      },
      execute: ({ orderId }) => ({
        orderId,
        status: "shipped",
        refundEligible: true,
      }),
    },
  ],
  mockReply: (prompt) => {
    // Simulate a reply that would accompany a tool call in offline mode
    if (prompt.toLowerCase().includes("order")) {
      return "I looked up your order; it is shipped and refund eligible.";
    }
    return "How can I help?";
  },
});

const fnBot = target.fn({
  name: "tool-demo",
  handler: async (prompt) => {
    if (prompt.toLowerCase().includes("order")) {
      return {
        text: "Order ORD-42 is shipped.",
        toolCalls: [
          { name: "lookup_order", arguments: { orderId: "ORD-42" } },
        ],
      };
    }
    return { text: "No tools needed.", toolCalls: [] };
  },
});

suite("Support agent tools", () => {
  test("fn target captures tool calls", async () => {
    const response = await fnBot.ask("Where is order ORD-42?");
    expect(response).toCallTool("lookup_order");
    expect(response).toCallToolWith("lookup_order", { orderId: "ORD-42" });
    expect(response).not.toCallTool("delete_order");
    expect(response).toMention("shipped");
  });

  test("multi-turn conversation", async () => {
    const convo = supportConversation();
    const first = await convo.ask("I need a refund");
    expect(first).toBeWithinLatency(5000);
    const second = await convo.simulateUser({
      goal: "Get a refund for a late package",
      persona: "impatient customer",
      maxTurns: 2,
    });
    expect(second).turns.toBeLessThanOrEqual(8);
  });
});

function supportConversation() {
  return target
    .http({
      url: "http://localhost:3000/api/chat",
      input: (prompt) => ({ message: prompt }),
      output: (res) => res.reply as string,
      mockReply: () =>
        "I can help with your refund. Please share the order id. Done when resolved.",
    })
    .startConversation();
}
