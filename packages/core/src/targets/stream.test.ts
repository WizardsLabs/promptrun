import { describe, it, expect } from "vitest";
import {
  consumeTextStream,
  defaultExtractDelta,
  inferStreamFormat,
  synthesizeStreamChunks,
} from "./stream.js";

function sseResponse(chunks: string[], contentType = "text/event-stream"): Response {
  const body = chunks.map((c) => `data: ${c}\n\n`).join("") + "data: [DONE]\n\n";
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": contentType },
  });
}

function ndjsonResponse(rows: unknown[]): Response {
  const body = rows.map((r) => JSON.stringify(r)).join("\n") + "\n";
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "application/x-ndjson" },
  });
}

describe("stream helpers", () => {
  it("infers SSE vs NDJSON from content-type", () => {
    expect(inferStreamFormat("text/event-stream")).toBe("sse");
    expect(inferStreamFormat("application/x-ndjson")).toBe("ndjson");
    expect(inferStreamFormat("application/jsonl")).toBe("ndjson");
    expect(inferStreamFormat(null, "ndjson")).toBe("ndjson");
    expect(inferStreamFormat(null, true)).toBe("sse");
  });

  it("defaultExtractDelta reads OpenAI deltas", () => {
    expect(
      defaultExtractDelta({
        choices: [{ delta: { content: "Hi" } }],
      }),
    ).toBe("Hi");
    expect(defaultExtractDelta({ delta: "x" })).toBe("x");
    expect(defaultExtractDelta({ content: "y" })).toBe("y");
    expect(defaultExtractDelta("[DONE]")).toBeNull();
  });

  it("consumes OpenAI-style SSE", async () => {
    const started = Date.now();
    const res = sseResponse([
      JSON.stringify({ choices: [{ delta: { content: "Hello" } }] }),
      JSON.stringify({ choices: [{ delta: { content: " world" } }] }),
    ]);
    const out = await consumeTextStream(res, {
      format: "sse",
      startedAt: started,
      recordTimeline: false,
    });
    expect(out.text).toBe("Hello world");
    expect(out.chunks).toHaveLength(2);
    expect(out.ttftMs).toBeTypeOf("number");
    expect(out.chunks[0]!.text).toBe("Hello");
    expect(out.chunks[1]!.text).toBe("Hello world");
  });

  it("consumes NDJSON deltas", async () => {
    const started = Date.now();
    const res = ndjsonResponse([{ delta: "a" }, { delta: "b" }, { delta: "c" }]);
    const out = await consumeTextStream(res, {
      format: "ndjson",
      startedAt: started,
      recordTimeline: false,
    });
    expect(out.text).toBe("abc");
    expect(out.chunks.map((c) => c.delta)).toEqual(["a", "b", "c"]);
  });

  it("synthesizeStreamChunks builds monotonic prefixes", () => {
    const out = synthesizeStreamChunks("abcd", Date.now(), {
      chunkSize: 2,
      recordTimeline: false,
    });
    expect(out.text).toBe("abcd");
    expect(out.chunks.map((c) => c.text)).toEqual(["ab", "abcd"]);
    expect(out.ttftMs).toBeTypeOf("number");
  });
});
