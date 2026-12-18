import { suite, test, expect, target, mockTools } from "@promptrun/core";

/**
 * Agent skeleton — mockTools + offline mockReply rounds.
 * Run only this file's cases: `promptrun run --tag agent`
 */
const tools = mockTools({
  lookup_order: ({ orderId }) => ({
    orderId,
    status: "shipped",
    refundEligible: true,
  }),
  create_refund: ({ orderId }) => ({
    ok: true,
    refundId: `RF-${orderId}`,
  }),
});

const agent = target.agent({
  name: "init-agent",
  system: "You are a support agent with order tools.",
  maxToolRounds: 3,
  tools,
  mockReply: (prompt, history) => {
    const hasTool = history.some((t) => t.role === "tool");
    const refundAsked = /refund|order/i.test(
      history
        .filter((t) => t.role === "user")
        .map((t) => t.content)
        .join("\n") + prompt,
    );

    if (!hasTool && refundAsked) {
      return {
        text: "",
        toolCalls: [
          { name: "lookup_order", arguments: { orderId: "ORD-42" } },
        ],
      };
    }

    if (hasTool && refundAsked) {
      const alreadyRefunded = history.some(
        (t) =>
          t.role === "tool" &&
          t.toolCalls?.some((c) => c.name === "create_refund"),
      );
      if (!alreadyRefunded) {
        return {
          text: "",
          toolCalls: [
            { name: "create_refund", arguments: { orderId: "ORD-42" } },
          ],
        };
      }
      return "Order ORD-42 is shipped. Refund RF-ORD-42 is open.";
    }

    if (hasTool) {
      return "Order ORD-42 is shipped and refund eligible.";
    }

    return "How can I help?";
  },
});

suite("Agent: order tools", { tags: ["agent"] }, () => {
  test("lookup then refund follows tool order", async () => {
    const response = await agent.ask(
      "Please look up order ORD-42 and start a refund",
    );

    expect(response).toFollowToolOrder(["lookup_order", "create_refund"]);
    expect(response).toCallToolsExactly(["lookup_order", "create_refund"]);
    expect(response).not.toCallTool("delete_order");
    expect(response).toMention("refund");
  });
});
