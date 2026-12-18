import { suite, test, expect, target } from "@promptrun/core";

/**
 * Offline agent suite: mock provider returns tool calls, local tools execute,
 * and the next model round sees tool results in history.
 */
const agent = target.agent({
  name: "support-agent",
  system: "You are a support agent with order tools.",
  maxToolRounds: 3,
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
  mockReply: (prompt, history) => {
    const hasToolResult = history.some((t) => t.role === "tool");
    if (!hasToolResult && /order/i.test(prompt)) {
      return {
        text: "",
        toolCalls: [
          { name: "lookup_order", arguments: { orderId: "ORD-42" } },
        ],
      };
    }
    if (hasToolResult) {
      return "I looked up your order; it is shipped and refund eligible.";
    }
    if (/refund|return/i.test(prompt)) {
      return "I can help with a refund once I have the order id.";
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

  test("agent runs tool round with history fidelity", async () => {
    const response = await agent.ask("Where is order ORD-42?");
    expect(response).toCallTool("lookup_order");
    expect(response).toCallToolWith("lookup_order", { orderId: "ORD-42" });
    expect(response).toMention("shipped");
    expect(response).toMention("refund");

    const roleTrace = response.turns.map((t) => t.role).join(">");
    expect(roleTrace).toContain("tool");
    const toolTurn = response.turns.find((t) => t.role === "tool");
    expect(toolTurn?.content ?? "").toContain("shipped");
  });

  test("agent multi-turn keeps prior turns for the next ask", async () => {
    const convo = agent.startConversation();
    const first = await convo.ask("I need a refund");
    expect(first).toMention("refund");

    const second = await convo.ask("Where is order ORD-42?");
    expect(second).toCallTool("lookup_order");
    expect(second).toMention("shipped");

    const transcript = convo
      .getTurns()
      .map((t) => `${t.role}:${t.content}`)
      .join("\n");
    expect(transcript).toContain("I need a refund");
    expect(transcript).toContain("Where is order ORD-42?");
    expect(transcript).toContain("tool:");
  });

  test("simulateUser continues the same agent history", async () => {
    const convo = agent.startConversation();
    const last = await convo.simulateUser({
      goal: "Get a refund for a late package",
      persona: "impatient customer",
      maxTurns: 2,
    });
    expect(last).turns.toBeLessThanOrEqual(12);
    const userCount = convo.getTurns().filter((t) => t.role === "user").length;
    expect(String(userCount)).toEqual("2");
  });
});
