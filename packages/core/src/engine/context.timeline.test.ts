import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  getCurrentContext,
  setCurrentContext,
  recordToolCall,
  recordToolResult,
  recordToolEvents,
  type TestContext,
} from "./context.js";
import { applyToolResults, mockTools } from "../targets/mock-tools.js";
import { synthesizeStreamChunks } from "../targets/stream.js";
import { createFnTarget } from "../targets/fn.js";

function emptyCtx(): TestContext {
  return {
    suite: "s",
    title: "t",
    testId: "s::t",
    tags: [],
    assertions: [],
    judgeConfig: {},
    judgeCostUsd: 0,
    timeline: [],
    steps: [],
  };
}

describe("timeline completeness (tools + streams)", () => {
  beforeEach(() => {
    setCurrentContext(emptyCtx());
  });
  afterEach(() => {
    setCurrentContext(null);
  });

  it("recordToolCall / recordToolResult emit first-class events", () => {
    recordToolCall({
      id: "c1",
      name: "lookup_order",
      arguments: { orderId: "ORD-1" },
    });
    recordToolResult({
      id: "c1",
      name: "lookup_order",
      arguments: { orderId: "ORD-1" },
      result: { status: "shipped" },
    });

    const types = getCurrentContext()!.timeline.map((e) => e.type);
    expect(types).toEqual(["tool:call", "tool:result"]);
    expect(getCurrentContext()!.timeline[0]?.data).toMatchObject({
      name: "lookup_order",
      arguments: { orderId: "ORD-1" },
    });
    expect(getCurrentContext()!.timeline[1]?.data).toMatchObject({
      name: "lookup_order",
      result: { status: "shipped" },
    });
  });

  it("recordToolEvents records result only when present", () => {
    recordToolEvents([
      { name: "a", arguments: {} },
      { name: "b", arguments: { x: 1 }, result: { ok: true } },
    ]);
    expect(getCurrentContext()!.timeline.map((e) => e.type)).toEqual([
      "tool:call",
      "tool:call",
      "tool:result",
    ]);
  });

  it("applyToolResults emits tool:call then tool:result", async () => {
    const tools = mockTools({
      lookup_order: ({ orderId }) => ({ orderId, status: "shipped" }),
    });
    await applyToolResults(tools, [
      { name: "lookup_order", arguments: { orderId: "ORD-42" } },
    ]);
    const events = getCurrentContext()!.timeline;
    expect(events.map((e) => e.type)).toEqual(["tool:call", "tool:result"]);
    expect(events[1]?.data).toMatchObject({
      name: "lookup_order",
      result: { orderId: "ORD-42", status: "shipped" },
    });
  });

  it("fn target records tool timeline events", async () => {
    const fn = createFnTarget({
      name: "offline",
      handler: () => ({
        text: "done",
        toolCalls: [
          {
            name: "ping",
            arguments: {},
            result: { pong: true },
          },
        ],
      }),
    });
    await fn.ask("hi");
    expect(getCurrentContext()!.timeline.map((e) => e.type)).toEqual([
      "tool:call",
      "tool:result",
    ]);
  });

  it("synthesizeStreamChunks emits stream:chunk events", () => {
    synthesizeStreamChunks("abcd", Date.now(), { chunkSize: 2 });
    const chunks = getCurrentContext()!.timeline.filter(
      (e) => e.type === "stream:chunk",
    );
    expect(chunks).toHaveLength(2);
    expect(chunks[0]?.data).toMatchObject({ index: 0, delta: "ab" });
    expect(chunks[1]?.data).toMatchObject({ index: 1, delta: "cd" });
  });
});
