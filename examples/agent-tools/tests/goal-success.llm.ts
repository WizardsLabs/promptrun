import { suite, test, expect, target } from "@promptrun/core";

/**
 * B5 — lightweight plan/goal success via `toAchieveGoal` over the transcript.
 * Uses simulateUser + mock judge so CI stays offline.
 */
const refundBot = target.http({
  name: "goal-refund-bot",
  url: "http://localhost:3000/api/chat",
  input: (prompt) => ({ message: prompt }),
  output: (res) => res.reply as string,
  mockReply: (prompt) => {
    const lower = prompt.toLowerCase();
    if (
      lower.includes("refund") ||
      lower.includes("late") ||
      lower.includes("package") ||
      lower.includes("goal:")
    ) {
      return "I've processed your refund for the late package. Your return is resolved. Done.";
    }
    return "How can I help with your order today?";
  },
});

suite("Goal success (toAchieveGoal)", () => {
  test("simulateUser refund goal is achieved", async () => {
    const goal = "Get a refund for a late package";
    const convo = refundBot.startConversation();
    const last = await convo.simulateUser({
      goal,
      persona: "impatient customer",
      maxTurns: 2,
    });

    expect(last).turns.toBeLessThanOrEqual(8);
    expect(last).toMention("refund");
    await expect(last).toAchieveGoal(goal);
  });

  test("ask-only transcript can still achieve a goal", async () => {
    const convo = refundBot.startConversation();
    const response = await convo.ask(
      "Please get me a refund for my late package",
    );
    await expect(response).toAchieveGoal("Get a refund for a late package");
  });
});
