/**
 * Offline reference-answer graders. Mock factuality and closed QA need no API key.
 * Docs: https://promptrunlanding.wizardslabs.com/docs
 */
import { suite, test, expect, target } from "@promptrun/core";

const bot = target.fn({
  name: "refund-bot",
  handler: () => "Refunds are available within 30 days with a receipt.",
});

const reference = "Refunds are available within 30 days with a receipt.";

suite("Reference-answer graders", () => {
  test("grades the refund answer against the reference", async () => {
    const response = await bot.ask("What is the refund window?");
    expect(response).toEqualIgnoringCase(reference);
    expect(response).toStartWith("Refunds");
    expect(response).toHaveRougeL(reference, 0.9);
    expect(response).toHaveLevenshteinAtMost(reference, 0);
    await expect(response).toBeFactual(reference);
    await expect(response).toPassClosedQA({
      input: "What is the refund window?",
      expected: "30 days with a receipt",
    });
  });
});
