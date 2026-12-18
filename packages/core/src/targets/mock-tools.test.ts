import { describe, it, expect } from "vitest";
import { mockTools, applyToolResults } from "./mock-tools.js";
import { createAgentTarget } from "./agent.js";
import { createHttpTarget } from "./http.js";

describe("mockTools", () => {
  it("builds AgentTool[] from name → fixed fn map", async () => {
    const tools = mockTools({
      lookup_order: ({ orderId }) => ({ orderId, status: "shipped" }),
      create_refund: () => ({ ok: true }),
    });

    expect(tools).toHaveLength(2);
    expect(tools[0]?.name).toBe("lookup_order");
    expect(tools[1]?.name).toBe("create_refund");
    expect(await tools[0]!.execute({ orderId: "ORD-1" })).toEqual({
      orderId: "ORD-1",
      status: "shipped",
    });
    expect(await tools.get("create_refund")!.execute({})).toEqual({ ok: true });
    expect(tools.specs.map((s) => s.name)).toEqual([
      "lookup_order",
      "create_refund",
    ]);
  });

  it("supports rich defs with description and parameters", () => {
    const tools = mockTools({
      ping: {
        description: "Health check",
        parameters: { type: "object", properties: {} },
        execute: () => ({ pong: true }),
      },
    });
    expect(tools[0]).toMatchObject({
      name: "ping",
      description: "Health check",
      parameters: { type: "object", properties: {} },
    });
  });

  it("apply fills results and unknown tools become errors", async () => {
    const tools = mockTools({
      ok: () => ({ status: "ok" }),
      boom: () => {
        throw new Error("nope");
      },
    });

    const filled = await tools.apply([
      { name: "ok", arguments: {} },
      { name: "boom", arguments: {} },
      { name: "missing", arguments: { x: 1 } },
    ]);

    expect(filled[0]?.result).toEqual({ status: "ok" });
    expect(filled[1]?.result).toEqual({ error: "Error: nope" });
    expect(filled[2]?.result).toEqual({ error: "unknown tool missing" });
  });

  it("applyToolResults matches MockTools.apply", async () => {
    const tools = mockTools({ echo: (args) => args });
    const calls = [{ name: "echo", arguments: { a: 1 } }];
    expect(await applyToolResults(tools, calls)).toEqual(
      await tools.apply(calls),
    );
  });

  it("works with target.agent offline tool rounds", async () => {
    const tools = mockTools({
      lookup_order: ({ orderId }) => ({
        orderId,
        status: "shipped",
        refundEligible: true,
      }),
    });

    const agent = createAgentTarget({
      name: "mock-tools-agent",
      tools,
      mockReply: (prompt, history) => {
        const hasTool = history.some((t) => t.role === "tool");
        if (!hasTool && /order/i.test(prompt)) {
          return {
            text: "",
            toolCalls: [
              { name: "lookup_order", arguments: { orderId: "ORD-99" } },
            ],
          };
        }
        if (hasTool) return "Order ORD-99 is shipped and refund eligible.";
        return "How can I help?";
      },
    });

    const response = await agent.ask("Where is order ORD-99?");
    expect(response.toolCalls[0]).toMatchObject({
      name: "lookup_order",
      result: {
        orderId: "ORD-99",
        status: "shipped",
        refundEligible: true,
      },
    });
    expect(response.text).toContain("shipped");
  });

  it("works with target.http offline mockReply + tool results", async () => {
    const tools = mockTools({
      lookup_order: ({ orderId }) => ({ orderId, status: "shipped" }),
    });

    const api = createHttpTarget({
      name: "mock-tools-http",
      url: "http://127.0.0.1:9/unreachable",
      input: (prompt) => ({ message: prompt }),
      output: (res) => res,
      tools,
      mockReply: (prompt) => ({
        text: `Looked up for: ${prompt}`,
        toolCalls: [
          { name: "lookup_order", arguments: { orderId: "ORD-7" } },
        ],
      }),
    });

    const response = await api.ask("status for ORD-7");
    expect(response.toolCalls).toHaveLength(1);
    expect(response.toolCalls[0]).toMatchObject({
      name: "lookup_order",
      arguments: { orderId: "ORD-7" },
      result: { orderId: "ORD-7", status: "shipped" },
    });
    expect(response.text).toContain("ORD-7");
  });
});
