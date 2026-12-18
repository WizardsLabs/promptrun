import { describe, expect, it } from "vitest";
import {
  exportTimelineAsLlmStub,
  stubFilenameForTest,
  turnsFromTimelineSteps,
} from "./export-llm-stub";
import { DEMO_RUN_A } from "./mock-data";
import type { TestCaseResult, TimelineStep } from "./types";

function caseById(id: string): TestCaseResult {
  for (const suite of DEMO_RUN_A.suites) {
    const hit = suite.tests.find((t) => t.id === id);
    if (hit) return hit;
  }
  throw new Error(`demo case not found: ${id}`);
}

describe("turnsFromTimelineSteps", () => {
  it("groups input → tool → response into turns", () => {
    const steps: TimelineStep[] = [
      {
        id: "1",
        type: "input",
        title: "u",
        timestamp: 0,
        data: { role: "user", content: "refund please" },
      },
      {
        id: "2",
        type: "tool",
        title: "t",
        timestamp: 1,
        data: { name: "lookup_order", args: { orderId: "1" }, result: { ok: true } },
      },
      {
        id: "3",
        type: "response",
        title: "a",
        timestamp: 2,
        data: { role: "assistant", content: "Done." },
      },
    ];
    const turns = turnsFromTimelineSteps(steps);
    expect(turns).toHaveLength(1);
    expect(turns[0]?.prompt).toBe("refund please");
    expect(turns[0]?.text).toBe("Done.");
    expect(turns[0]?.toolCalls).toEqual([
      {
        name: "lookup_order",
        arguments: { orderId: "1" },
        result: { ok: true },
      },
    ]);
  });
});

describe("exportTimelineAsLlmStub (H4 shape)", () => {
  it("exports billing.refund.happy as offline .llm.ts stub", () => {
    const test = caseById("billing.refund.happy");
    const src = exportTimelineAsLlmStub(test);

    expect(stubFilenameForTest(test)).toBe(
      "exported-billing.refund.happy.llm.ts",
    );

    // Header / provenance
    expect(src).toContain("Exported from PromptRun visual runner timeline");
    expect(src).toContain("billing.refund.happy");
    expect(src).toContain("Generated offline — no telemetry");

    // Imports + suite shape
    expect(src).toContain(
      'import { suite, test, expect, target } from "@promptrun/core"',
    );
    expect(src).toContain('suite("Exported: billing"');
    expect(src).toContain('tags: ["billing", "tools", "smoke"]');
    expect(src).toContain('test("issues refund for eligible order"');

    // Replay payload from timeline
    expect(src).toContain("const REPLAY =");
    expect(src).toContain(
      "I need a refund for order #4821 — arrived damaged.",
    );
    expect(src).toContain("lookup_order");
    expect(src).toContain("create_refund");
    expect(src).toContain('name: "exported-billing.refund.happy"');
    expect(src).toContain("target.fn");

    // Assertions mapped from timeline
    expect(src).toContain('expect(response).toCallTool("create_refund")');
    expect(src).toContain("await expect(response).toSatisfy(");
    expect(src).toContain(
      "Reply acknowledges damage and states refund amount + timeline",
    );
  });

  it("maps not_called tool asserts from failed policy case", () => {
    const test = caseById("billing.refund.ineligible");
    const src = exportTimelineAsLlmStub(test);
    expect(src).toContain('expect(response).not.toCallTool("create_refund")');
    expect(src).toContain(
      "Must refuse cash refund and explain the policy window",
    );
  });

  it("uses startConversation for multi-input timelines", () => {
    const test: TestCaseResult = {
      id: "multi.turn",
      suite: "chat",
      title: "two asks",
      status: "passed",
      tags: [],
      steps: [
        {
          id: "a",
          type: "input",
          title: "1",
          timestamp: 0,
          data: { content: "hello" },
        },
        {
          id: "b",
          type: "response",
          title: "1r",
          timestamp: 1,
          data: { content: "Hi there" },
        },
        {
          id: "c",
          type: "input",
          title: "2",
          timestamp: 2,
          data: { content: "refund?" },
        },
        {
          id: "d",
          type: "response",
          title: "2r",
          timestamp: 3,
          data: { content: "Sure, refund window is 30 days." },
        },
      ],
      assertions: [],
      metrics: {
        inputTokens: 1,
        outputTokens: 1,
        costUsd: 0,
        latencyMs: 1,
      },
    };
    const src = exportTimelineAsLlmStub(test);
    expect(src).toContain("startConversation()");
    expect(src).toContain("await convo.ask(REPLAY[0]!.prompt)");
    expect(src).toContain("await convo.ask(REPLAY[1]!.prompt)");
  });

  it("still emits a runnable skeleton when steps lack conversation", () => {
    const test: TestCaseResult = {
      id: "empty.steps",
      suite: "x",
      title: "blank",
      status: "pending",
      tags: [],
      steps: [],
      assertions: [{ name: "tool.ping.called", passed: false }],
      metrics: {
        inputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
        latencyMs: 0,
      },
    };
    const src = exportTimelineAsLlmStub(test);
    expect(src).toContain("No input/response steps");
    expect(src).toContain('expect(response).toCallTool("ping")');
  });
});
