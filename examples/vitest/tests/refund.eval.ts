/**
 * Offline Vitest adapter example.
 * Docs: https://promptrunlanding.wizardslabs.com/docs#guide/vitest
 */
import { test, expect, target } from "@promptrun/core/vitest";

const bot = target.fn({
  handler: () => "Refunds are available within 30 days with a receipt.",
});

test("refund policy", async () => {
  const response = await bot.ask("Can I return this?");
  expect(response).toMention("refund");
  await expect(response).toSatisfy("Refunds are available with a receipt");
});
