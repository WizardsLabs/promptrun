import { suite, test, expect, target } from "@promptrun/core";

/**
 * Provider target with no API key. First run with `--save-recordings` caches
 * the mock reply; later runs replay from fixtures/recordings/run.json so the
 * response stays stable even if mock defaults change.
 */
const assistant = target.provider({
  name: "demo-provider",
  model: "gpt-4o-mini",
  system: "You are a concise support assistant.",
  mockReply: (prompt) => {
    const p = prompt.toLowerCase();
    if (p.includes("hours")) {
      return "We are open Monday–Friday, 9am–6pm Eastern.";
    }
    return `Recorded mock reply for: ${prompt}`;
  },
});

suite("Record/replay: provider", () => {
  test("replays store-hours answer from fixture", async () => {
    const response = await assistant.ask("What are your store hours?");
    expect(response).toMention("Monday");
    expect(response).toContain("9am");
    expect(response).toBeWithinLatency(50);
  });
});
