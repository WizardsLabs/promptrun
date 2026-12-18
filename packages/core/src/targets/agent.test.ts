import { describe, it, expect } from "vitest";
import { createAgentTarget } from "./agent.js";
import type { ConversationTurn } from "../types/run-result.js";

describe("target.agent conversation fidelity", () => {
  it("passes full multi-turn history on each ask", async () => {
    const seen: ConversationTurn[][] = [];
    const agent = createAgentTarget({
      name: "history-agent",
      tools: [
        {
          name: "noop",
          execute: () => ({}),
        },
      ],
      mockReply: (_prompt, history) => {
        seen.push(history.map((t) => ({ ...t, toolCalls: t.toolCalls?.map((c) => ({ ...c })) })));
        return `ack:${history.filter((t) => t.role === "user").length}`;
      },
    });

    const convo = agent.startConversation({ system: "You are a test agent." });
    const first = await convo.ask("hello");
    expect(first.text).toBe("ack:1");

    const second = await convo.ask("follow up");
    expect(second.text).toBe("ack:2");

    // Second model call must include the first user + assistant turns
    const secondCall = seen[1]!;
    expect(secondCall.map((t) => t.role)).toEqual([
      "system",
      "user",
      "assistant",
      "user",
    ]);
    expect(secondCall.find((t) => t.role === "user" && t.content === "hello")).toBeTruthy();
    expect(secondCall.find((t) => t.role === "assistant" && t.content === "ack:1")).toBeTruthy();
    expect(secondCall.at(-1)).toMatchObject({ role: "user", content: "follow up" });

    const turns = convo.getTurns();
    expect(turns.filter((t) => t.role === "user").map((t) => t.content)).toEqual([
      "hello",
      "follow up",
    ]);
  });

  it("executes tools and feeds tool results into the next round", async () => {
    const seen: ConversationTurn[][] = [];
    const executions: unknown[] = [];

    const agent = createAgentTarget({
      name: "tool-agent",
      maxToolRounds: 3,
      tools: [
        {
          name: "lookup_order",
          description: "Look up an order",
          parameters: {
            type: "object",
            properties: { orderId: { type: "string" } },
            required: ["orderId"],
          },
          execute: (args) => {
            executions.push(args);
            return { orderId: args.orderId, status: "shipped" };
          },
        },
      ],
      mockReply: (prompt, history) => {
        seen.push(history.map((t) => ({ ...t })));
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
          return "Order ORD-42 is shipped.";
        }
        return "How can I help?";
      },
    });

    const response = await agent.ask("Where is order ORD-42?");

    expect(executions).toEqual([{ orderId: "ORD-42" }]);
    expect(response.toolCalls).toHaveLength(1);
    expect(response.toolCalls[0]).toMatchObject({
      name: "lookup_order",
      arguments: { orderId: "ORD-42" },
      result: { orderId: "ORD-42", status: "shipped" },
    });
    expect(response.toolCalls[0]?.id).toBeTruthy();
    expect(response.text).toBe("Order ORD-42 is shipped.");

    // Round 2 must include assistant tool_calls + tool result turn
    expect(seen.length).toBeGreaterThanOrEqual(2);
    const round2 = seen[1]!;
    expect(round2.some((t) => t.role === "assistant" && t.toolCalls?.length)).toBe(true);
    const toolTurn = round2.find((t) => t.role === "tool");
    expect(toolTurn?.content).toContain("shipped");
    expect(toolTurn?.toolCalls?.[0]?.id).toBe(response.toolCalls[0]?.id);

    expect(response.turns.map((t) => t.role)).toEqual([
      "system",
      "user",
      "assistant",
      "tool",
      "assistant",
    ]);
  });

  it("simulateUser keeps prior turns across synthesized user messages", async () => {
    const seen: ConversationTurn[][] = [];
    const agent = createAgentTarget({
      name: "sim-agent",
      tools: [{ name: "noop", execute: () => ({}) }],
      mockReply: (_prompt, history) => {
        seen.push(history.map((t) => ({ ...t })));
        return "working on it";
      },
    });

    const convo = agent.startConversation();
    const last = await convo.simulateUser({
      goal: "Get a refund",
      persona: "impatient customer",
      maxTurns: 2,
    });

    expect(last.text).toBe("working on it");
    expect(seen).toHaveLength(2);
    expect(seen[1]!.filter((t) => t.role === "user").length).toBe(2);
    expect(seen[1]!.some((t) => t.role === "assistant")).toBe(true);

    const users = convo.getTurns().filter((t) => t.role === "user");
    expect(users[0]?.content).toContain("Goal: Get a refund");
    expect(users[1]?.content).toContain("Continue:");
  });

  it("stops after maxToolRounds even if tools keep being requested", async () => {
    let rounds = 0;
    const agent = createAgentTarget({
      name: "cap-agent",
      maxToolRounds: 2,
      tools: [
        {
          name: "ping",
          execute: () => ({ ok: true }),
        },
      ],
      mockReply: () => {
        rounds += 1;
        return {
          text: `round-${rounds}`,
          toolCalls: [{ name: "ping", arguments: {} }],
        };
      },
    });

    const response = await agent.ask("loop");
    expect(rounds).toBe(2);
    expect(response.toolCalls).toHaveLength(2);
    expect(response.text).toBe("round-2");
  });
});
