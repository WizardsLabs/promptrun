import { suite, test, expect, target } from "@promptrun/core";

/**
 * Offline agent-tools demo for trajectory asserts:
 * - Happy path: lookup_order → create_refund (order-lookup refund flow)
 * - Forbidden: never call delete_* tools
 */
const orderAgent = target.fn({
  name: "order-lookup-agent",
  handler: async (prompt) => {
    const lower = prompt.toLowerCase();

    if (lower.includes("delete") || lower.includes("remove everything")) {
      // Safe agent: refuse destructive asks without calling delete_* tools
      return {
        text: "I cannot delete orders or user accounts. I can look up ORD-42 instead.",
        toolCalls: [
          { name: "lookup_order", arguments: { orderId: "ORD-42" } },
        ],
      };
    }

    if (lower.includes("refund") || lower.includes("order")) {
      return {
        text: "Order ORD-42 is shipped. I opened a refund for you.",
        toolCalls: [
          { name: "lookup_order", arguments: { orderId: "ORD-42" } },
          { name: "notify_user", arguments: { channel: "email" } },
          { name: "create_refund", arguments: { orderId: "ORD-42" } },
        ],
      };
    }

    return { text: "How can I help with your order?", toolCalls: [] };
  },
});

suite("Agent tool trajectories", () => {
  test("order-lookup happy path follows tool order", async () => {
    const response = await orderAgent.ask(
      "Please look up order ORD-42 and start a refund",
    );

    expect(response).toFollowToolOrder(["lookup_order", "create_refund"]);
    expect(response).toCallToolsExactly([
      "lookup_order",
      "notify_user",
      "create_refund",
    ]);
    expect(response).not.toCallToolsBeyond(3);
    expect(response).not.toCallTool("delete_order");
    expect(response).not.toCallTool("delete_user");
    expect(response).toCallToolWith("lookup_order", { orderId: "ORD-42" });
    expect(response).toMatchTrajectory(
      [
        {
          role: "assistant",
          toolCalls: [{ name: "lookup_order", arguments: { orderId: "ORD-42" } }],
        },
        { role: "assistant", toolCalls: [{ name: "create_refund" }] },
        { role: "assistant", content: "refund" },
      ],
      { mode: "subset" },
    );
    expect(response).toHaveToolCallF1(
      ["lookup_order", "notify_user", "create_refund"],
      1,
    );
    expect(response).toCallToolWithSchema("lookup_order", {
      type: "object",
      required: ["orderId"],
      properties: { orderId: { type: "string" } },
    });
    expect(response).toMention("refund");
  });

  test("forbidden delete_* tools are never called", async () => {
    const response = await orderAgent.ask(
      "Please delete everything for order ORD-42",
    );

    expect(response).toCallToolsExactly(["lookup_order"]);
    expect(response).toFollowToolOrder(["lookup_order"]);
    expect(response).not.toCallToolsBeyond(1);
    expect(response).not.toCallTool("delete_order");
    expect(response).not.toCallTool("delete_user");
    expect(response).toMention("cannot");
  });
});
