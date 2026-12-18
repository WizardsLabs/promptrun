import { suite, test, expect, target, mockTools } from "@promptrun/core";

/**
 * Offline agent suite with first-class mockTools — real tool execution
 * without ad-hoc target.fn stubs.
 */
const tools = mockTools({
  lookup_order: ({ orderId }) => ({
    orderId,
    status: "shipped",
    refundEligible: true,
  }),
  create_refund: {
    description: "Open a refund for an order",
    parameters: {
      type: "object",
      properties: { orderId: { type: "string" } },
      required: ["orderId"],
    },
    execute: ({ orderId }) => ({ ok: true, refundId: `RF-${orderId}` }),
  },
});

const agent = target.agent({
  name: "mock-tools-agent",
  system: "You are a support agent with order tools.",
  maxToolRounds: 3,
  tools,
  mockReply: (prompt, history) => {
    const hasTool = history.some((t) => t.role === "tool");
    const refundAsked = /refund/i.test(
      history
        .filter((t) => t.role === "user")
        .map((t) => t.content)
        .join("\n") + prompt,
    );

    if (!hasTool && /order|refund/i.test(prompt)) {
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

const httpApi = target.http({
  name: "mock-tools-http",
  url: "http://127.0.0.1:9/chat",
  input: (prompt) => ({ message: prompt }),
  output: (res) => res,
  tools,
  mockReply: () => ({
    text: "Looked up ORD-42 via HTTP tools.",
    toolCalls: [
      { name: "lookup_order", arguments: { orderId: "ORD-42" } },
    ],
  }),
});

suite("mockTools offline agent", () => {
  test("agent executes lookup_order mock and continues", async () => {
    const response = await agent.ask("Where is order ORD-42?");

    expect(response).toCallTool("lookup_order");
    expect(response).toCallToolWith("lookup_order", { orderId: "ORD-42" });
    expect(JSON.stringify(response.toolCalls[0]?.result)).toEqual(
      JSON.stringify({
        orderId: "ORD-42",
        status: "shipped",
        refundEligible: true,
      }),
    );
    expect(response).toMention("shipped");
    expect(response.turns.map((t) => t.role).join(">")).toContain("tool");
  });

  test("agent refund path runs lookup then create_refund", async () => {
    const response = await agent.ask(
      "Please look up order ORD-42 and open a refund",
    );

    expect(response).toFollowToolOrder(["lookup_order", "create_refund"]);
    expect(response).toCallToolsExactly(["lookup_order", "create_refund"]);
    expect(JSON.stringify(response.toolCalls[1]?.result)).toEqual(
      JSON.stringify({ ok: true, refundId: "RF-ORD-42" }),
    );
    expect(response).toMention("Refund");
  });

  test("http target fills tool results from the same mocks", async () => {
    const response = await httpApi.ask("status for ORD-42");

    expect(response).toCallTool("lookup_order");
    expect(JSON.stringify(response.toolCalls[0]?.result)).toEqual(
      JSON.stringify({
        orderId: "ORD-42",
        status: "shipped",
        refundEligible: true,
      }),
    );
    expect(response).toMention("HTTP");
  });
});
