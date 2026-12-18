import { suite, test, expect, target, step } from "@promptrun/core";
import { startMockSseServer } from "../mock-sse-server.js";

const server = await startMockSseServer();

const sseChat = target.http({
  name: "mock-sse-chat",
  url: `${server.url}/v1/chat`,
  stream: "sse",
  input: (prompt) => ({ message: prompt }),
  output: (res) => (res as { text?: string }).text ?? "",
});

const ndjsonChat = target.http({
  name: "mock-ndjson-chat",
  url: `${server.url}/v1/chat/ndjson`,
  stream: "ndjson",
  input: (prompt) => ({ message: prompt }),
  output: (res) => (res as { text?: string }).text ?? "",
});

const providerStream = target.provider({
  name: "mock-provider-stream",
  stream: true,
  mockReply: (prompt) =>
    prompt.toLowerCase().includes("refund")
      ? "Refunds are available within 30 days."
      : `Streamed reply: ${prompt.slice(0, 40)}`,
});

suite("Streaming chat (SSE / NDJSON)", () => {
  test("SSE target exposes text, ttftMs, and monotonic chunks", async () => {
    const response = await step("ask SSE", () =>
      sseChat.ask("Can I return this item?"),
    );

    expect(response).toMention("refund");
    expect(response).toHaveTTFTBelow(2000);
    expect(response).toStreamMonotonically();
    expect(response).toBeWithinLatency(5000);

    if (!response.streamChunks || response.streamChunks.length < 2) {
      throw new Error("Expected multiple SSE chunks from mock server");
    }
  });

  test("NDJSON target streams deltas", async () => {
    const response = await ndjsonChat.ask("hello there");
    expect(response).toMention("Hello");
    expect(response).toHaveTTFTBelow(2000);
    expect(response).toStreamMonotonically();
  });

  test("provider stream:true synthesizes chunks offline", async () => {
    const response = await providerStream.ask("I need a refund");
    expect(response).toMention("Refund");
    expect(response).toHaveTTFTBelow(500);
    expect(response).toStreamMonotonically();
  });
});
