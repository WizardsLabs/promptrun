/**
 * Offline DAG rubric. Each node ask is one mock judge call.
 * Docs: https://promptrunlanding.wizardslabs.com/docs
 */
import { suite, test, expect, target } from "@promptrun/core";

const bot = target.fn({
  name: "refund-bot",
  handler: () =>
    "Refunds are available within 30 days with a receipt. I can help you start one.",
});

suite("DAG refund rubric", () => {
  test("applies the 30-day rule and stays professional", async () => {
    const response = await bot.ask("Can I return this?");
    await expect(response).toFollowDag({
      name: "Refund policy",
      nodes: [
        {
          id: "eligible",
          ask: "Did the assistant apply the 30-day refund rule?",
          yes: "tone",
          no: { score: 0 },
        },
        {
          id: "tone",
          ask: "Was the reply professional and helpful?",
          yes: { score: 1 },
          no: { score: 0.4 },
        },
      ],
    });
  });
});
