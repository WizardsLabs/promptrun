import { suite, test, expect, target } from "@promptrun/core";

const bot = target.fn({
  name: "ci-baseline-bot",
  handler: (prompt: string) => {
    const p = prompt.toLowerCase();
    if (p.includes("refund") || p.includes("return")) {
      return "Yes — you can request a refund within 30 days with your receipt.";
    }
    return "Hi! I'm the support assistant.";
  },
});

suite("CI baseline smoke", () => {
  test("refund mentions policy", async () => {
    const response = await bot.ask("Can I get a refund?");
    expect(response).toMention("refund");
  });

  test("greeting is brief", async () => {
    const response = await bot.ask("hello");
    expect(response).toMention("support");
    expect(response).toUseFewerTokensThan(100);
  });
});
