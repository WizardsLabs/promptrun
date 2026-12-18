import {
  suite,
  test,
  expect,
  target,
  mockTools,
  getCurrentContext,
} from "@promptrun/core";

/**
 * E5 — tool call/result as first-class timeline events (offline).
 * Uses mockTools + target.agent so CI sees `tool:call` / `tool:result` on the rail.
 */
const tools = mockTools({
  lookup_order: ({ orderId }) => ({
    orderId,
    status: "shipped",
    refundEligible: true,
  }),
  create_refund: ({ orderId }) => ({ ok: true, refundId: `RF-${orderId}` }),
});

const agent = target.agent({
  name: "timeline-tools-agent",
  system: "You are a support agent with order tools.",
  maxToolRounds: 3,
  tools,
  mockReply: (prompt, history) => {
    const hasLookup = history.some(
      (t) =>
        t.role === "tool" &&
        t.toolCalls?.some((c) => c.name === "lookup_order"),
    );
    const hasRefund = history.some(
      (t) =>
        t.role === "tool" &&
        t.toolCalls?.some((c) => c.name === "create_refund"),
    );

    if (!hasLookup && /order|refund/i.test(prompt)) {
      return {
        text: "",
        toolCalls: [
          { name: "lookup_order", arguments: { orderId: "ORD-42" } },
        ],
      };
    }

    if (hasLookup && !hasRefund) {
      return {
        text: "",
        toolCalls: [
          { name: "create_refund", arguments: { orderId: "ORD-42" } },
        ],
      };
    }

    return "Order ORD-42 is shipped. Refund RF-ORD-42 is open.";
  },
});

suite("Tool timeline completeness", () => {
  test("agent tool rounds emit tool:call and tool:result events", async () => {
    const response = await agent.ask(
      "Please look up order ORD-42 and start a refund",
    );

    expect(response).toFollowToolOrder(["lookup_order", "create_refund"]);
    expect(response).toHaveToolResult("lookup_order", {
      status: "shipped",
    });
    expect(response).toHaveToolResult("create_refund", { ok: true });
    expect(response).toMention("Refund");

    const ctx = getCurrentContext();
    if (!ctx) {
      throw new Error("Expected active test context for timeline checks");
    }

    const types = ctx.timeline.map((e) => e.type);
    const calls = types.filter((t) => t === "tool:call");
    const results = types.filter((t) => t === "tool:result");

    if (calls.length < 2 || results.length < 2) {
      throw new Error(
        `Expected ≥2 tool:call and ≥2 tool:result, got call=${calls.length} result=${results.length} types=${types.join(",")}`,
      );
    }

    // call/result pairs stay ordered for each tool
    let callIdx = 0;
    let resultIdx = 0;
    for (const t of types) {
      if (t === "tool:call") callIdx++;
      if (t === "tool:result") {
        resultIdx++;
        if (resultIdx > callIdx) {
          throw new Error("tool:result appeared before matching tool:call");
        }
      }
    }
  });
});
