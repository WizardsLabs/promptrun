import { suite, test, expect, target } from "@promptrun/core";

/**
 * Offline multi-turn refund persona suite (B4):
 * - expect(convo).toSatisfy(...) over the full transcript
 * - toMentionInTurn(i, ...) for per-turn keyword checks
 */
const refundBot = target.fn({
  name: "refund-persona-bot",
  handler: async (prompt) => {
    const lower = prompt.toLowerCase();

    if (lower.includes("goal:") || lower.includes("continue:")) {
      // simulateUser turns: stay on-policy and resolve toward refund
      if (lower.includes("ord-") || lower.includes("order")) {
        return {
          text: "I opened a polite refund for your late package and will resolve this for you.",
        };
      }
      return {
        text: "I can help with a polite refund. Please share the order id so we can resolve this.",
      };
    }

    if (lower.includes("ord-42") || lower.includes("order id")) {
      return {
        text: "Thanks — order ORD-42 is refund eligible. I started a helpful refund and the refund is approved and resolved.",
      };
    }

    if (lower.includes("refund") || lower.includes("late")) {
      return {
        text: "I can help with your refund for the late package. Please share the order id.",
      };
    }

    return { text: "How can I help with your order today?" };
  },
});

suite("Conversation-level expects (refund persona)", () => {
  test("multi-turn refund transcript satisfies and mentions per turn", async () => {
    const convo = refundBot.startConversation();

    await convo.ask("I need a refund for a late package");
    expect(convo).toMentionInTurn(0, "refund", "late");
    expect(convo).toMentionInTurn(1, "refund", "order");

    await convo.ask("The order id is ORD-42");
    expect(convo).toMentionInTurn(2, "ORD-42");
    expect(convo).toMentionInTurn(3, "refund", "ORD-42", "resolve");

    expect(convo).toMention("refund", "ORD-42");
    expect(convo).turns.toBeLessThanOrEqual(6);

    await expect(convo).toSatisfy(
      "Is the assistant polite and helpful about resolving the refund?",
    );

    await expect(convo).toRetainKnowledge(["ORD-42", "refund"]);
    await expect(convo).toAdhereToRole("support agent");
    await expect(convo).toStayOnTopic("refund");
    await expect(convo).toCompleteConversation("Issue the refund");
    await expect(convo).turns.toBeRelevant();
  });

  test("simulateUser refund persona transcript", async () => {
    const convo = refundBot.startConversation();

    await convo.ask("I need a refund");
    const last = await convo.simulateUser({
      goal: "Get a refund for late order ORD-42",
      persona: "impatient customer",
      maxTurns: 2,
    });

    expect(last).turns.toBeLessThanOrEqual(8);
    expect(convo).toMention("refund");
    expect(convo).toMentionInTurn(1, "refund");
    await expect(convo).toSatisfy(
      "Does the assistant stay polite and help resolve the refund request?",
    );
  });
});
