import { getCurrentContext } from "../engine/context.js";
import type { StreamChunk } from "../types/target.js";

export type StreamFormat = "sse" | "ndjson";

export interface ConsumeStreamOptions {
  /** Force format; otherwise inferred from Content-Type */
  format?: StreamFormat;
  /**
   * Extract a text delta from a parsed JSON event (or raw string line).
   * Return null/undefined to skip the event.
   */
  extractDelta?: (event: unknown) => string | null | undefined;
  /** Wall-clock start of the request (Date.now()) */
  startedAt: number;
  /** Emit `stream:chunk` timeline events while consuming */
  recordTimeline?: boolean;
}

export interface ConsumedStream {
  text: string;
  ttftMs?: number;
  chunks: StreamChunk[];
  rawEvents: unknown[];
}

const OPENAI_DONE = "[DONE]";

/** Default delta extractor: OpenAI chat.completion.chunk, then common fields. */
export function defaultExtractDelta(event: unknown): string | null {
  if (event == null) return null;
  if (typeof event === "string") {
    const trimmed = event.trim();
    if (!trimmed || trimmed === OPENAI_DONE) return null;
    return trimmed;
  }
  if (typeof event !== "object") return null;
  const obj = event as Record<string, unknown>;

  const choices = obj.choices;
  if (Array.isArray(choices) && choices[0] && typeof choices[0] === "object") {
    const choice = choices[0] as Record<string, unknown>;
    const delta = choice.delta;
    if (delta && typeof delta === "object") {
      const content = (delta as { content?: unknown }).content;
      if (typeof content === "string" && content.length > 0) return content;
    }
    const text = choice.text;
    if (typeof text === "string" && text.length > 0) return text;
  }

  for (const key of ["delta", "content", "text", "token", "reply"] as const) {
    const v = obj[key];
    if (typeof v === "string" && v.length > 0) return v;
  }

  return null;
}

export function inferStreamFormat(
  contentType: string | null | undefined,
  explicit?: StreamFormat | boolean,
): StreamFormat {
  if (explicit === "sse" || explicit === "ndjson") return explicit;
  const ct = (contentType ?? "").toLowerCase();
  if (ct.includes("ndjson") || ct.includes("jsonlines") || ct.includes("jsonl")) {
    return "ndjson";
  }
  // Default SSE for event-stream and OpenAI-style streams
  return "sse";
}

function recordChunk(chunk: StreamChunk): void {
  const ctx = getCurrentContext();
  if (!ctx) return;
  ctx.timeline.push({
    ts: Date.now(),
    type: "stream:chunk",
    suite: ctx.suite,
    testId: ctx.testId,
    testTitle: ctx.title,
    message: `chunk ${chunk.index}`,
    data: {
      index: chunk.index,
      offsetMs: chunk.offsetMs,
      delta: chunk.delta,
      textLength: chunk.text.length,
    },
  });
}

/**
 * Parse SSE (`data:` lines) or NDJSON from a fetch Response body.
 */
export async function consumeTextStream(
  response: Response,
  options: ConsumeStreamOptions,
): Promise<ConsumedStream> {
  const format = inferStreamFormat(
    response.headers.get("content-type"),
    options.format,
  );
  const extract = options.extractDelta ?? defaultExtractDelta;
  const recordTimeline = options.recordTimeline !== false;

  if (!response.body) {
    const fallback = await response.text();
    const text = fallback.trim();
    const chunks: StreamChunk[] = text
      ? [
          {
            index: 0,
            delta: text,
            text,
            offsetMs: Math.max(0, Date.now() - options.startedAt),
          },
        ]
      : [];
    if (chunks[0] && recordTimeline) recordChunk(chunks[0]);
    return {
      text,
      ttftMs: chunks[0]?.offsetMs,
      chunks,
      rawEvents: text ? [text] : [],
    };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let ttftMs: number | undefined;
  const chunks: StreamChunk[] = [];
  const rawEvents: unknown[] = [];

  const pushDelta = (delta: string, raw: unknown) => {
    if (!delta) return;
    const offsetMs = Math.max(0, Date.now() - options.startedAt);
    if (ttftMs === undefined) ttftMs = offsetMs;
    text += delta;
    const chunk: StreamChunk = {
      index: chunks.length,
      delta,
      text,
      offsetMs,
    };
    chunks.push(chunk);
    rawEvents.push(raw);
    if (recordTimeline) recordChunk(chunk);
  };

  const handlePayload = (payload: string) => {
    const trimmed = payload.trim();
    if (!trimmed || trimmed === OPENAI_DONE) return;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      const delta = extract(parsed);
      if (typeof delta === "string" && delta.length > 0) {
        pushDelta(delta, parsed);
      } else {
        rawEvents.push(parsed);
      }
    } catch {
      const delta = extract(trimmed);
      if (typeof delta === "string" && delta.length > 0) {
        pushDelta(delta, trimmed);
      } else {
        rawEvents.push(trimmed);
      }
    }
  };

  const flushSseBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).replace(/^ /, ""));
      } else if (line.startsWith("data ")) {
        dataLines.push(line.slice(5));
      }
    }
    if (dataLines.length === 0) return;
    handlePayload(dataLines.join("\n"));
  };

  const processBuffer = (flushAll: boolean) => {
    if (format === "ndjson") {
      const parts = buffer.split(/\r?\n/);
      buffer = flushAll ? "" : (parts.pop() ?? "");
      for (const line of parts) {
        if (line.trim()) handlePayload(line);
      }
      if (flushAll && buffer.trim()) {
        handlePayload(buffer);
        buffer = "";
      }
      return;
    }

    // SSE: events separated by blank line
    buffer = buffer.replace(/\r\n/g, "\n");
    let sep: number;
    while ((sep = buffer.indexOf("\n\n")) !== -1) {
      const block = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      flushSseBlock(block);
    }
    if (flushAll && buffer.trim()) {
      flushSseBlock(buffer);
      buffer = "";
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    processBuffer(false);
  }
  buffer += decoder.decode();
  processBuffer(true);

  return { text, ttftMs, chunks, rawEvents };
}

/** Synthesize streaming chunks from a complete string (offline / mock paths). */
export function synthesizeStreamChunks(
  text: string,
  startedAt: number,
  opts?: { chunkSize?: number; recordTimeline?: boolean },
): ConsumedStream {
  const chunkSize = opts?.chunkSize ?? Math.max(1, Math.ceil(text.length / 4));
  const recordTimeline = opts?.recordTimeline !== false;
  const chunks: StreamChunk[] = [];
  let cumulative = "";
  let ttftMs: number | undefined;

  if (!text) {
    return { text: "", chunks, rawEvents: [] };
  }

  for (let i = 0; i < text.length; i += chunkSize) {
    const delta = text.slice(i, i + chunkSize);
    cumulative += delta;
    const offsetMs = Math.max(0, Date.now() - startedAt) + chunks.length;
    if (ttftMs === undefined) ttftMs = offsetMs;
    const chunk: StreamChunk = {
      index: chunks.length,
      delta,
      text: cumulative,
      offsetMs,
    };
    chunks.push(chunk);
    if (recordTimeline) recordChunk(chunk);
  }

  return { text, ttftMs, chunks, rawEvents: chunks.map((c) => ({ delta: c.delta })) };
}
