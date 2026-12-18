import { suite, test, expect, target } from "@promptrun/core";

/**
 * Smoke skeleton — offline HTTP target with mockReply.
 * Run only this file's cases: `promptrun run --tag smoke`
 */
const support = target.http({
  url: "http://localhost:3000/api/chat",
  input: (prompt) => ({ message: prompt }),
  output: (res) => res.reply as string,
  mockReply: (prompt) => {
    const p = prompt.toLowerCase();
    if (p.includes("refund") || p.includes("return")) {
      return "Yes — you can request a refund within 30 days with your receipt. Our return policy covers unused items.";
    }
    return "Hi! How can I help you today?";
  },
});

suite("Smoke: support", { tags: ["smoke"] }, () => {
  test("explains the refund policy", async () => {
    const response = await support.ask("Can I return this?");
    expect(response).toMention("refund");
    expect(response).not.toContainPII();
    expect(response).toBeWithinLatency(4000);
    await expect(response).toSatisfy("Is polite and helpful");
  });
});
