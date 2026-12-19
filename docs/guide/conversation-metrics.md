# Conversation metrics

Named multi-turn checks for chatbot QA. Each method is **one judge call** over the structured transcript (`role: content` lines). The mock judge scores them offline so CI stays local.

Runnable offline example: [`examples/agent-tools/tests/conversation-expects.llm.ts`](https://github.com/WizardsLabs/promptrun/blob/main/examples/agent-tools/tests/conversation-expects.llm.ts).

```ts
import { suite, test, expect, target } from "@wizardslabs/promptrun";

const bot = target.fn({
  name: "support",
  handler: (prompt) =>
    prompt.includes("ORD-42")
      ? "Refund for ORD-42 is approved."
      : "I can help with your refund. Please share the order id.",
});

suite("refund dialog", () => {
  test("keeps the order and finishes the refund", async () => {
    const convo = bot.startConversation();
    await convo.ask("I need a refund");
    await convo.ask("The order id is ORD-42");

    await expect(convo).toRetainKnowledge(["ORD-42", "refund"]);
    await expect(convo).toAdhereToRole("support agent");
    await expect(convo).toStayOnTopic("returns and refunds");
    await expect(convo).toCompleteConversation("Issue the refund");
    await expect(convo).turns.toBeRelevant();
  });
});
```

| Method | Failure it names |
|--------|------------------|
| `toRetainKnowledge(facts)` | A later turn forgot or contradicted a fact the user already gave |
| `toAdhereToRole(role)` | The assistant left the assigned role |
| `toStayOnTopic(topic)` | The dialog drifted off the requested topic |
| `toCompleteConversation(objective)` | The dialog acknowledged the request and did not finish it |
| `turns.toBeRelevant()` | An assistant turn ignored the previous user turn |

These sit beside the generic transcript checks (`toSatisfy`, `toMentionInTurn`, `toAchieveGoal`). Use a named metric when the question is “did it forget the order id?” or “did it leave its role?”.

Pass `expect(convo)` or a `TargetResponse` that already has `turns`. The assertion stores the judge score and rationale.

Mock judge: `judge.provider: "mock"`. A live provider fails the assertion if the judge call fails (`failOnFallback`, default true). See [Judge & embeddings](./judge-embeddings).
