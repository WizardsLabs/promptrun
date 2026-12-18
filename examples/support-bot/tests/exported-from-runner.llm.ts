/**
 * H4 documented example — same shape as **Save as test** from the visual runner.
 * Source timeline: runner-ui demo case `billing.refund.happy` (mock-data).
 *
 * Offline stub (`target.fn` + REPLAY). Replace with your real target when adapting.
 * Run: `pnpm --filter support-bot test` (CI) or `promptrun run` in this folder.
 * No telemetry.
 */
import { suite, test, expect, target } from "@promptrun/core";

/** Canned turns reconstructed from the case timeline (edit / replace). */
const REPLAY = [
  {
    "prompt": "I need a refund for order #4821 — arrived damaged.",
    "text": "I've issued a full refund of $48.50 for order #4821. You should see it in 3–5 business days.",
    "toolCalls": [
      {
        "name": "lookup_order",
        "arguments": {
          "orderId": "4821",
        },
      },
      {
        "name": "create_refund",
        "arguments": {
          "orderId": "4821",
          "reason": "damaged",
        },
      },
    ],
  },
] as const;

const exportedStub = target.fn({
  name: "exported-billing.refund.happy",
  handler: (prompt, options) => {
    const userCount =
      options?.history?.filter((t) => t.role === "user").length ?? 0;
    const turn =
      REPLAY.find((t) => t.prompt === prompt) ??
      REPLAY[Math.min(userCount, REPLAY.length - 1)]!;
    return {
      text: turn.text,
      toolCalls: turn.toolCalls.map((c) => ({
        name: c.name,
        arguments: { ...c.arguments },
      })),
    };
  },
});

suite("Exported: billing", { tags: ["billing", "tools", "smoke", "export"] }, () => {
  test("issues refund for eligible order", async () => {
    const response = await exportedStub.ask(REPLAY[0]!.prompt);
    expect(response).toCallTool("create_refund");
    expect(response).toCallTool("lookup_order");
    expect(response).toMention("#4821");
    expect(response).toMention("refund");
    // Downloaded stubs may include the timeline's judge criterion via toSatisfy;
    // use a mock-friendly wording here so CI stays offline-deterministic.
    await expect(response).toSatisfy("Is polite and helpful about the refund");
  });
});
