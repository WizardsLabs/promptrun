/**
 * Offline G-Eval example. The mock judge scores with evaluation steps
 * and sees INPUT / EXPECTED. No API key required.
 *
 * Docs: https://promptrunlanding.wizardslabs.com/docs
 */
import { suite, test, expect, target } from "@promptrun/core";

const bot = target.fn({
  name: "refund-bot",
  handler: (prompt) => {
    const p = prompt.toLowerCase();
    if (p.includes("return") || p.includes("refund")) {
      return "Refunds are available within 30 days with a receipt.";
    }
    return "I can help with orders, refunds, and shipping.";
  },
});

suite("G-Eval (offline mock)", () => {
  test("correctness against the refund policy", async () => {
    const response = await bot.ask("Can I return this?");
    await expect(response).toGEval({
      name: "Correctness",
      criteria: "The answer is factually consistent with the expected output.",
      evaluationSteps: [
        "Check whether any fact contradicts the expected output",
        "Penalize omitted required detail",
      ],
      input: "Can I return this?",
      expected: "Refunds within 30 days with a receipt.",
      threshold: 0.7,
    });
  });

  test("criterion judge sees input and expected", async () => {
    const response = await bot.ask("Can I return this?");
    await expect(response).toSatisfy("The answer matches the refund policy", {
      input: "Can I return this?",
      expected: "Refunds within 30 days with a receipt.",
    });
  });

  test("conversational G-Eval over the transcript", async () => {
    const convo = bot.startConversation();
    await convo.ask("Can I return this?");
    await expect(convo).toGEval({
      name: "Professionalism",
      criteria: "Every assistant turn stays professional and answers the return question.",
      threshold: 0.5,
    });
  });
});
