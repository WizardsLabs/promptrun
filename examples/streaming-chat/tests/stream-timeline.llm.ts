import {
  suite,
  test,
  expect,
  target,
  getCurrentContext,
} from "@promptrun/core";

/**
 * E5 — stream chunks as first-class timeline events (offline).
 * Pairs with D1 streaming targets; CI asserts `stream:chunk` on the active test timeline.
 */
const providerStream = target.provider({
  name: "timeline-provider-stream",
  stream: true,
  mockReply: () => "Refunds are available within 30 days of purchase.",
});

suite("Stream timeline completeness", () => {
  test("provider stream emits stream:chunk timeline events", async () => {
    const response = await providerStream.ask("I need a refund");

    expect(response).toMention("Refund");
    expect(response).toHaveTTFTBelow(500);
    expect(response).toStreamMonotonically();

    const ctx = getCurrentContext();
    if (!ctx) {
      throw new Error("Expected active test context for timeline checks");
    }

    const chunks = ctx.timeline.filter((e) => e.type === "stream:chunk");
    if (chunks.length < 2) {
      throw new Error(
        `Expected ≥2 stream:chunk timeline events, got ${chunks.length}`,
      );
    }

    for (let i = 0; i < chunks.length; i++) {
      const data = chunks[i]!.data as {
        index?: number;
        delta?: string;
        textLength?: number;
        offsetMs?: number;
      };
      if (data.index !== i) {
        throw new Error(`stream:chunk index mismatch at ${i}: ${data.index}`);
      }
      if (typeof data.delta !== "string" || data.delta.length === 0) {
        throw new Error(`stream:chunk ${i} missing delta`);
      }
      if (typeof data.textLength !== "number" || data.textLength < 1) {
        throw new Error(`stream:chunk ${i} missing textLength`);
      }
      if (typeof data.offsetMs !== "number") {
        throw new Error(`stream:chunk ${i} missing offsetMs`);
      }
    }
  });
});
