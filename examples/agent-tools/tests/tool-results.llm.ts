import { suite, test, expect, target, matchPartial } from "@promptrun/core";

/**
 * Offline demo for tool result & argument matchers (B2):
 * - toHaveToolResult with partial objects, predicates, RegExp
 * - matchPartial helper
 * - toCallToolWith nested partial deep match
 */
const refundAgent = target.fn({
  name: "refund-result-agent",
  handler: async (prompt) => {
    const lower = prompt.toLowerCase();

    if (lower.includes("refund") || lower.includes("order")) {
      return {
        text: "Order ORD-42 is shipped and refund RF-9 is open.",
        toolCalls: [
          {
            name: "lookup_order",
            arguments: {
              orderId: "ORD-42",
              meta: { source: "chat", locale: "en" },
            },
            result: {
              orderId: "ORD-42",
              status: "shipped",
              refundEligible: true,
              items: [{ sku: "WIDGET", qty: 1, priceUsd: 42 }],
            },
          },
          {
            name: "create_refund",
            arguments: { orderId: "ORD-42", reason: "late" },
            result: { ok: true, refundId: "RF-9", amountUsd: 42 },
          },
          {
            name: "notify_user",
            arguments: { channel: "email" },
            result: "sent:email",
          },
        ],
      };
    }

    return { text: "How can I help with your order?", toolCalls: [] };
  },
});

suite("Agent tool results", () => {
  test("lookup and refund results match partially", async () => {
    const response = await refundAgent.ask(
      "Please look up order ORD-42 and start a refund",
    );

    expect(response).toCallToolWith("lookup_order", {
      orderId: "ORD-42",
      meta: { source: "chat" },
    });
    expect(response).toHaveToolResult("lookup_order", {
      status: "shipped",
      items: [{ sku: "WIDGET" }],
    });
    expect(response).toHaveToolResult(
      "lookup_order",
      matchPartial({ refundEligible: true }),
    );
    expect(response).toHaveToolResult("create_refund", (result) => {
      return (
        !!result &&
        typeof result === "object" &&
        (result as { ok?: boolean; refundId?: string }).ok === true &&
        (result as { refundId?: string }).refundId === "RF-9"
      );
    });
    expect(response).toHaveToolResult("notify_user", /sent:/);
    expect(response).toMention("refund");
  });
});
