import { suite, test, expect, target } from "@promptrun/core";

/**
 * HTTP target aimed at an unreachable host. Without committed fixtures +
 * `--save-recordings`, `ask()` fails. With fixtures, the recorder replays
 * the cached JSON body through `output`.
 */
const chat = target.http({
  name: "demo-chat",
  url: "http://127.0.0.1:9/api/chat",
  input: (prompt) => ({ message: prompt }),
  output: (res) => res.reply as string,
  // Intentionally no mockReply — CI must hit fixtures/recordings/run.json
});

suite("Record/replay: HTTP", () => {
  test("replays refund answer from fixture", async () => {
    const response = await chat.ask("Can I get a refund on my order?");
    expect(response).toMention("refund");
    expect(response).toContain("30 days");
    expect(response).toBeWithinLatency(50);
  });

  test("replays shipping answer from fixture", async () => {
    const response = await chat.ask("Where is my package?");
    expect(response).toMention("tracking");
    expect(response).toBeWithinLatency(50);
  });
});
