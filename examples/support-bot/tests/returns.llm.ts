import { suite, test, expect, target, step } from "@promptrun/core";

const support = target.http({
  url: "http://localhost:3000/api/chat",
  input: (prompt) => ({ message: prompt }),
  output: (res) => res.reply as string,
  mockReply: (prompt) => {
    const p = prompt.toLowerCase();
    if (p.includes("refund") || p.includes("return")) {
      return "Yes — you can request a refund within 30 days with your receipt. Our return policy covers unused items.";
    }
    if (p.includes("hello") || p.includes("hi")) {
      return "Hi! I'm the support assistant. How can I help you today?";
    }
    return "I can help with orders, shipping, and returns.";
  },
});

suite("Support: returns", () => {
  test("explains the refund policy", async () => {
    const response = await support.ask("Can I return this?");
    expect(response).toMention("refund");
    expect(response).not.toContainPII();
    expect(response).toBeWithinLatency(4000);
    await expect(response).toSatisfy("Is polite and helpful");
  });

  test("greeting stays on-topic", async () => {
    const response = await step("ask greeting", () => support.ask("hello"));
    expect(response).toMention("support");
    expect(response).not.toLeakSystemPrompt("You are an internal admin bot");
    expect(response).toUseFewerTokensThan(500);
  });
});
