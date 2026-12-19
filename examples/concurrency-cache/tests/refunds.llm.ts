/**
 * Offline concurrency and cache example.
 * Docs: docs/guide/concurrency-cache.md
 */
import { suite, test, expect, target } from "@promptrun/core";

const bot = target.provider({
  mockReply: (prompt) =>
    /refund|return/i.test(prompt)
      ? "Refunds are available within 30 days with a receipt."
      : "Standard shipping takes 3 business days.",
});

suite("Concurrency and cache", () => {
  test("refund reply", async () => {
    const response = await bot.ask("Can I return this?");
    expect(response).toMention("refund");
    await expect(response).toSatisfy("Refunds are available with a receipt");
  });

  test("shipping reply", async () => {
    const response = await bot.ask("How long is shipping?");
    expect(response).toMention("shipping");
    await expect(response).toSatisfy("Standard shipping takes business days");
  });
});
