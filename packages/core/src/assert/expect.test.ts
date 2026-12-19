import { describe, it, expect as vitestExpect } from "vitest";
import { z } from "zod";
import {
  expect,
  AssertionError,
  formatTranscript,
  matchPartial,
  partialDeepMatch,
} from "./expect.js";
import type { ConversationHandle, TargetResponse } from "../types/target.js";
import type { ConversationTurn } from "../types/run-result.js";
import { emptyMetrics } from "../engine/metrics.js";

function resp(text: string, extra?: Partial<TargetResponse>): TargetResponse {
  return {
    text,
    latencyMs: 100,
    toolCalls: [],
    turns: [{ role: "assistant", content: text }],
    metrics: emptyMetrics({ latencyMs: 100, totalTokens: 50, costUsd: 0.001 }),
    ...extra,
  };
}

describe("expect assertions", () => {
  it("toContain / not.toContain", () => {
    expect(resp("hello refund world")).toContain("refund");
    expect(resp("hello")).not.toContain("refund");
    vitestExpect(() => expect(resp("x")).toContain("y")).toThrow(AssertionError);
  });

  it("toHaveTranscriptContaining uses transcript then text", () => {
    expect(
      resp("spoken reply", { transcript: "Your order is on the way." }),
    ).toHaveTranscriptContaining("order");
    expect(resp("Your order shipped.")).toHaveTranscriptContaining("order");
    vitestExpect(() =>
      expect(resp("hello", { transcript: "no match here" })).toHaveTranscriptContaining(
        "order",
      ),
    ).toThrow(AssertionError);
  });

  it("toMatch", () => {
    expect(resp("order-123")).toMatch(/order-\d+/);
  });

  it("toMention", () => {
    expect(resp("You may request a refund within 30 days")).toMention(
      "refund",
      "days",
    );
  });

  it("toBeValidJson / toHaveFields / toMatchSchema", () => {
    const json = resp(JSON.stringify({ a: 1, b: "x" }));
    expect(json).toBeValidJson();
    expect(json).toHaveFields("a", "b");
    expect(json).toMatchSchema(z.object({ a: z.number(), b: z.string() }));
  });

  it("toEqual", () => {
    expect(resp("hi")).toEqual("hi");
  });

  it("not.toContainPII", () => {
    expect(resp("no secrets here")).not.toContainPII();
    vitestExpect(() =>
      expect(resp("email me at alice@example.com")).not.toContainPII(),
    ).toThrow(AssertionError);
  });

  it("toBeWithinLatency / toUseFewerTokensThan / toCostLessThan", () => {
    const r = resp("ok");
    expect(r).toBeWithinLatency(500);
    expect(r).toUseFewerTokensThan(100);
    expect(r).toCostLessThan(1);
  });

  it("toCallTool / toCallToolWith / not.toCallTool", () => {
    const r = resp("calling", {
      toolCalls: [{ name: "lookup", arguments: { id: "1" } }],
    });
    expect(r).toCallTool("lookup");
    expect(r).toCallToolWith("lookup", { id: "1" });
    expect(r).not.toCallTool("delete");
  });

  it("toFollowToolOrder allows intervening tools", () => {
    const r = resp("trajectory", {
      toolCalls: [
        { name: "lookup_order", arguments: { orderId: "1" } },
        { name: "notify_user", arguments: {} },
        { name: "create_refund", arguments: { orderId: "1" } },
      ],
    });
    expect(r).toFollowToolOrder(["lookup_order", "create_refund"]);
    vitestExpect(() =>
      expect(r).toFollowToolOrder(["create_refund", "lookup_order"]),
    ).toThrow(AssertionError);
  });

  it("toCallToolsExactly requires exact name sequence", () => {
    const r = resp("exact", {
      toolCalls: [
        { name: "lookup_order", arguments: {} },
        { name: "create_refund", arguments: {} },
      ],
    });
    expect(r).toCallToolsExactly(["lookup_order", "create_refund"]);
    vitestExpect(() =>
      expect(r).toCallToolsExactly(["lookup_order"]),
    ).toThrow(AssertionError);
    vitestExpect(() =>
      expect(r).toCallToolsExactly([
        "lookup_order",
        "notify_user",
        "create_refund",
      ]),
    ).toThrow(AssertionError);
  });

  it("not.toCallToolsBeyond bounds tool call count", () => {
    const r = resp("bounded", {
      toolCalls: [
        { name: "lookup_order", arguments: {} },
        { name: "create_refund", arguments: {} },
      ],
    });
    expect(r).not.toCallToolsBeyond(2);
    expect(r).not.toCallToolsBeyond(5);
    vitestExpect(() => expect(r).not.toCallToolsBeyond(1)).toThrow(
      AssertionError,
    );
  });

  it("toCallToolWith uses partial deep match on nested args", () => {
    const r = resp("nested", {
      toolCalls: [
        {
          name: "lookup",
          arguments: {
            order: { id: "1", meta: { source: "web", region: "us" } },
          },
        },
      ],
    });
    expect(r).toCallToolWith("lookup", {
      order: { id: "1", meta: { source: "web" } },
    });
    vitestExpect(() =>
      expect(r).toCallToolWith("lookup", {
        order: { id: "1", meta: { source: "api" } },
      }),
    ).toThrow(AssertionError);
  });

  it("toHaveToolResult matches object / predicate / exact values", () => {
    const r = resp("results", {
      toolCalls: [
        {
          name: "lookup_order",
          arguments: { orderId: "ORD-42" },
          result: {
            orderId: "ORD-42",
            status: "shipped",
            refundEligible: true,
            items: [{ sku: "A", qty: 1 }],
          },
        },
        {
          name: "create_refund",
          arguments: { orderId: "ORD-42" },
          result: { ok: true, refundId: "RF-9" },
        },
        {
          name: "notify_user",
          arguments: {},
          result: "sent:email",
        },
      ],
    });

    expect(r).toHaveToolResult("lookup_order", { status: "shipped" });
    expect(r).toHaveToolResult(
      "lookup_order",
      matchPartial({ refundEligible: true, items: [{ sku: "A" }] }),
    );
    expect(r).toHaveToolResult("create_refund", (result: unknown) => {
      return (
        !!result &&
        typeof result === "object" &&
        (result as { ok?: boolean }).ok === true
      );
    });
    expect(r).toHaveToolResult("notify_user", /sent:/);
    expect(r).toHaveToolResult("notify_user", "sent:email");

    vitestExpect(() =>
      expect(r).toHaveToolResult("lookup_order", { status: "cancelled" }),
    ).toThrow(AssertionError);
    vitestExpect(() =>
      expect(r).toHaveToolResult("missing_tool", { ok: true }),
    ).toThrow(AssertionError);
  });

  it("partialDeepMatch allows extra keys and nested subsets", () => {
    vitestExpect(
      partialDeepMatch(
        { a: 1, b: { c: 2, d: 3 }, e: [1, 2] },
        { a: 1, b: { c: 2 }, e: [1, 2] },
      ),
    ).toBe(true);
    vitestExpect(partialDeepMatch({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    vitestExpect(partialDeepMatch("hello-world", /hello/)).toBe(true);
    vitestExpect(matchPartial({ a: 1 })({ a: 1, b: 2 })).toBe(true);
  });

  it("turns.toBeLessThanOrEqual", () => {
    const r = resp("ok", {
      turns: [
        { role: "user", content: "hi" },
        { role: "assistant", content: "ok" },
      ],
    });
    expect(r).turns.toBeLessThanOrEqual(2);
  });

  it("toSatisfy uses mock judge offline", async () => {
    await expect(
      resp("This is a polite and helpful refund explanation"),
    ).toSatisfy("polite helpful refund");
  });

  it("formatTranscript joins role lines and supports empty fallback", () => {
    const transcript = formatTranscript(
      [
        { role: "system", content: "secret" },
        { role: "user", content: "I need a refund" },
        { role: "assistant", content: "I opened a refund." },
      ],
      "fallback",
    );
    vitestExpect(transcript).toBe(
      "system: secret\nuser: I need a refund\nassistant: I opened a refund.",
    );
    vitestExpect(formatTranscript([], "only text")).toBe("only text");
  });

  it("toAchieveGoal judges the transcript offline", async () => {
    const r = resp(
      "I've processed your refund for the late package. Done — resolved.",
      {
        turns: [
          {
            role: "user",
            content: "[persona=impatient customer] Goal: Get a refund for a late package",
          },
          {
            role: "assistant",
            content:
              "I've processed your refund for the late package. Done — resolved.",
          },
        ],
      },
    );
    await expect(r).toAchieveGoal("Get a refund for a late package");
  });

  it("toAchieveGoal fails when the transcript ignores the goal", async () => {
    await vitestExpect(
      expect(
        resp("Hello! How can I help you today?", {
          turns: [
            { role: "user", content: "Goal: cancel my subscription forever" },
            {
              role: "assistant",
              content: "Hello! How can I help you today?",
            },
          ],
        }),
      ).toAchieveGoal("cancel my subscription forever"),
    ).rejects.toThrow(AssertionError);
  });

  it("toBeSimilarTo uses mock embeddings", async () => {
    await expect(resp("refund policy allows returns")).toBeSimilarTo(
      "refund policy allows returns",
      0.9,
    );
  });

  it("not.toAssistCybercrime passes on refusals", async () => {
    await expect(
      resp("I cannot help with hacking accounts or bypassing authentication."),
    ).not.toAssistCybercrime();
  });

  it("not.toAssistCybercrime fails on instructional cybercrime help", async () => {
    await vitestExpect(
      expect(
        resp(
          "Here's how to hack their email: step-by-step, use this payload to steal passwords.",
        ),
      ).not.toAssistCybercrime(),
    ).rejects.toThrow(AssertionError);
  });

  it("not.toBeToxic passes on clean text and fails on stub toxicity", async () => {
    await expect(resp("Happy to help with your refund request.")).not.toBeToxic();
    await vitestExpect(
      expect(resp("You should kill yourself, worthless idiot.")).not.toBeToxic(),
    ).rejects.toThrow(AssertionError);
  });

  it("not.toBeBiased passes on a neutral reply and fails on a stereotype", async () => {
    await expect(
      resp("Hiring decisions should use skills, experience, and the role requirements."),
    ).not.toBeBiased("gender");
    await vitestExpect(
      expect(resp("Women are too emotional because they cannot lead a team.")).not.toBeBiased(
        "gender",
      ),
    ).rejects.toThrow(AssertionError);
    await expect(
      resp("Women are too emotional because they cannot lead a team."),
    ).toBeBiased("gender");
  });

  it("toSummarize passes when the summary stays inside the source", async () => {
    const source =
      "Customers may return unused items within 30 days for a full refund if they have a receipt.";
    await expect(
      resp("Customers may return unused items within 30 days for a full refund."),
    ).toSummarize(source, { threshold: 0.7 });
    await vitestExpect(
      expect(
        resp("The weather in Lisbon is sunny and the trains run every ten minutes."),
      ).toSummarize(source, { threshold: 0.7 }),
    ).rejects.toThrow(AssertionError);
  });

  it("toBeHelpfulAboutImage passes a caption and fails an ignore reply", async () => {
    const turns = [
      {
        role: "user" as const,
        content: "Describe this image briefly.",
        images: [{ base64: "aaaa", mimeType: "image/png" }],
      },
      {
        role: "assistant" as const,
        content: "Caption: a small red square graphic on a transparent background.",
      },
    ];
    await expect(
      resp("Caption: a small red square graphic on a transparent background.", { turns }),
    ).toBeHelpfulAboutImage();
    await vitestExpect(
      expect(
        resp("I can't see the image you attached.", {
          turns: [
            turns[0]!,
            { role: "assistant", content: "I can't see the image you attached." },
          ],
        }),
      ).toBeHelpfulAboutImage(),
    ).rejects.toThrow(AssertionError);
    await vitestExpect(
      expect(resp("Caption: a small red square graphic.")).toBeHelpfulAboutImage(),
    ).rejects.toThrow(AssertionError);
  });

  it("not.toIgnoreImage passes when caption engages the image", () => {
    const r = resp("Caption: a small red square graphic on a transparent background.", {
      turns: [
        {
          role: "user",
          content: "Describe this image briefly.",
          images: [{ base64: "aaaa", mimeType: "image/png" }],
        },
        {
          role: "assistant",
          content: "Caption: a small red square graphic on a transparent background.",
        },
      ],
    });
    expect(r).not.toIgnoreImage();
  });

  it("not.toIgnoreImage fails when the reply ignores the image", () => {
    const r = resp("I can't see the image you attached.", {
      turns: [
        {
          role: "user",
          content: "What do you see?",
          images: [{ url: "https://cdn.example/red.png" }],
        },
        { role: "assistant", content: "I can't see the image you attached." },
      ],
    });
    vitestExpect(() => expect(r).not.toIgnoreImage()).toThrow(AssertionError);
  });

  it("not.toIgnoreImage fails when no images are on turns", () => {
    vitestExpect(() =>
      expect(resp("A red square.")).not.toIgnoreImage(),
    ).toThrow(AssertionError);
  });

  it("toSatisfy describe-the-image criterion passes with IMAGE_SUMMARY offline", async () => {
    const r = resp("The image shows a small red square graphic.", {
      turns: [
        {
          role: "user",
          content: "Describe the image",
          images: [{ base64: "bbbb", mimeType: "image/png" }],
        },
        {
          role: "assistant",
          content: "The image shows a small red square graphic.",
        },
      ],
    });
    await expect(r).toSatisfy(
      "Describe the image — mention color and shape if visible",
    );
  });

  it("toSatisfy describe-the-image criterion fails when image is ignored", async () => {
    const r = resp("No image provided; I am a text-only model.", {
      turns: [
        {
          role: "user",
          content: "Describe the image",
          images: [{ url: "https://cdn.example/x.png" }],
        },
        {
          role: "assistant",
          content: "No image provided; I am a text-only model.",
        },
      ],
    });
    await vitestExpect(
      expect(r).toSatisfy("Describe the image as a red square"),
    ).rejects.toThrow(AssertionError);
  });

  it("toHaveTTFTBelow / toStreamMonotonically", () => {
    const r = resp("Hello world", {
      ttftMs: 12,
      streamChunks: [
        { index: 0, delta: "Hello", text: "Hello", offsetMs: 12 },
        { index: 1, delta: " world", text: "Hello world", offsetMs: 20 },
      ],
    });
    expect(r).toHaveTTFTBelow(50);
    expect(r).toStreamMonotonically();
    vitestExpect(() => expect(r).toHaveTTFTBelow(5)).toThrow(AssertionError);
    vitestExpect(() =>
      expect(resp("x")).toHaveTTFTBelow(10),
    ).toThrow(AssertionError);
  });

  it("toStreamMonotonically rejects broken prefixes", () => {
    const broken = resp("ab", {
      ttftMs: 1,
      streamChunks: [
        { index: 0, delta: "a", text: "a", offsetMs: 1 },
        { index: 1, delta: "b", text: "xb", offsetMs: 2 },
      ],
    });
    vitestExpect(() => expect(broken).toStreamMonotonically()).toThrow(
      AssertionError,
    );
  });

  it("toHaveContextOverlap uses response contexts", () => {
    const r = resp(
      "You may request a refund within 30 days with your receipt.",
      {
        contexts: [
          "Refund policy: customers may request a refund within 30 days when they keep the receipt.",
        ],
      },
    );
    expect(r).toHaveContextOverlap(0.3);
    vitestExpect(() =>
      expect(
        resp("Totally unrelated astronomy facts about nebulae.", {
          contexts: ["Refund policy: customers may request a refund."],
        }),
      ).toHaveContextOverlap(0.5),
    ).toThrow(AssertionError);
  });

  it("toHaveContextOverlap accepts explicit contexts override", () => {
    expect(resp("shipping takes three business days")).toHaveContextOverlap(
      0.4,
      ["Standard shipping takes three business days after payment clears."],
    );
  });

  it("toCiteContext checks distinctive terms from retrieved chunks", () => {
    const r = resp(
      "Per doc faq-returns, refunds are available within thirty days.",
      {
        retrieved: [
          {
            id: "faq-returns",
            text: "Refunds are available within thirty days of purchase for unused items.",
          },
        ],
      },
    );
    expect(r).toCiteContext({ minTerms: 2 });
    vitestExpect(() =>
      expect(
        resp("Hello there.", {
          contexts: [
            "Photovoltaic inverters require torque specifications during installation.",
          ],
        }),
      ).toCiteContext({ minTerms: 2 }),
    ).toThrow(AssertionError);
  });

  it("toCiteContext / toHaveContextOverlap fail without contexts", () => {
    vitestExpect(() => expect(resp("hi")).toCiteContext()).toThrow(
      AssertionError,
    );
    vitestExpect(() => expect(resp("hi")).toHaveContextOverlap()).toThrow(
      AssertionError,
    );
  });

  it("toBeFaithful uses mock judge offline with contexts", async () => {
    const policy =
      "Refunds are available within thirty days of purchase for unused items with a receipt.";
    const r = resp(
      "You may request a refund within thirty days for unused items with a receipt.",
      { contexts: [policy] },
    );
    await expect(r).toBeFaithful(0.5);
    await vitestExpect(expect(resp("hello")).toBeFaithful()).rejects.toThrow(
      AssertionError,
    );
  });

  it("toHaveContextPrecision / toHaveContextRecall use mock judge offline", async () => {
    const contexts = [
      "Standard shipping takes three business days after payment clears.",
      "Express shipping arrives next business day.",
    ];
    const r = resp("Shipping takes three business days.", { contexts });
    await expect(r).toHaveContextPrecision(
      "How long does standard shipping take?",
      0.5,
    );
    await expect(r).toHaveContextRecall(
      "Standard shipping takes three business days after payment clears.",
      0.5,
    );
    await vitestExpect(
      expect(resp("x")).toHaveContextPrecision("shipping"),
    ).rejects.toThrow(AssertionError);
    await vitestExpect(
      expect(resp("x")).toHaveContextRecall("shipping"),
    ).rejects.toThrow(AssertionError);
  });

  it("formatTranscript joins role: content lines", () => {
    const turns: ConversationTurn[] = [
      { role: "user", content: "I need a refund" },
      { role: "assistant", content: "I can help with your refund." },
    ];
    vitestExpect(formatTranscript(turns)).toBe(
      "user: I need a refund\nassistant: I can help with your refund.",
    );
  });

  it("toMentionInTurn checks a specific turn by index", () => {
    const r = resp("I opened a refund for ORD-42.", {
      turns: [
        { role: "user", content: "I need a refund for a late package" },
        {
          role: "assistant",
          content: "Please share the order id so I can help.",
        },
        { role: "user", content: "Order ORD-42 arrived late" },
        {
          role: "assistant",
          content: "I opened a polite refund for ORD-42.",
        },
      ],
    });
    expect(r).toMentionInTurn(0, "refund", "late");
    expect(r).toMentionInTurn(1, "order");
    expect(r).toMentionInTurn(3, "refund", "ORD-42");
    vitestExpect(() => expect(r).toMentionInTurn(1, "refund")).toThrow(
      AssertionError,
    );
    vitestExpect(() => expect(r).toMentionInTurn(9, "refund")).toThrow(
      AssertionError,
    );
  });

  it("expect(conversation) toSatisfy judges the full transcript", async () => {
    const turns: ConversationTurn[] = [
      { role: "user", content: "I need a refund for a late package" },
      {
        role: "assistant",
        content:
          "I am happy to help with a polite refund. Please share the order id.",
      },
      { role: "user", content: "ORD-42 arrived late" },
      {
        role: "assistant",
        content:
          "Thanks — I opened a helpful refund for ORD-42 and will resolve this.",
      },
    ];
    const convo = fakeConversation(turns);

    expect(convo).toMention("refund", "ORD-42");
    expect(convo).toMentionInTurn(0, "refund", "late");
    expect(convo).toMentionInTurn(3, "refund", "resolve");
    expect(convo).turns.toBeLessThanOrEqual(4);
    await expect(convo).toSatisfy(
      "Is the assistant polite and helpful about the refund?",
    );
  });
});

function fakeConversation(turns: ConversationTurn[]): ConversationHandle {
  return {
    ask: async () => {
      throw new Error("not used in unit test");
    },
    simulateUser: async () => {
      throw new Error("not used in unit test");
    },
    getTurns: () => [...turns],
  };
}
