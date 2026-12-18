import { suite, test, expect, target, step } from "@promptrun/core";

/**
 * Demonstrates per-test flaky options:
 *   test(title, { repeat, passRate, judgeVotes }, fn)
 *
 * The mock fails every 3rd attempt so a 5× repeat with passRate 0.6 lands as
 * `flaky` (soft-pass, CLI exit 0) — the same pattern you'd use for a shipping
 * FAQ that sometimes drifts under a live model.
 */
let attempt = 0;

const shippingFaq = target.fn({
  name: "shipping-faq",
  handler: (prompt) => {
    attempt += 1;
    const p = prompt.toLowerCase();
    if (!p.includes("ship") && !p.includes("deliver") && !p.includes("package")) {
      return "I can help with orders, shipping, and returns.";
    }
    // Intentional intermittent miss — models flake on ETA wording
    if (attempt % 3 === 0) {
      return "Thanks for reaching out! How else can I help today?";
    }
    return "Your package typically ships in 2–3 business days via standard shipping. You'll get a tracking link once it leaves the warehouse.";
  },
});

suite("Support: shipping FAQ (flaky options)", { tags: ["flaky"] }, () => {
  test(
    "answers when will my order ship",
    { repeat: 5, passRate: 0.6, judgeVotes: 3, tags: ["shipping"] },
    async () => {
      const response = await step("ask shipping ETA", () =>
        shippingFaq.ask("When will my order ship?"),
      );
      expect(response).toMention("ship");
      expect(response).not.toContainPII();
      await expect(response).toSatisfy(
        "Is helpful and mentions shipping or tracking",
      );
    },
  );
});
