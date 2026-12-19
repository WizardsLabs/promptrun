import type {
  AskOptions,
  ConversationHandle,
  SimulateUserOptions,
  TargetHandle,
  TargetResponse,
} from "../types/target.js";
import type {
  ConversationTurn,
  RetrievedChunk,
  ToolCall,
} from "../types/run-result.js";
import { buildMetrics, emptyMetrics } from "../engine/metrics.js";
import { recordAsk, recordToolEvents } from "../engine/context.js";
import {
  getActiveRecorder,
  recordingKey,
} from "../record/index.js";
import { readCache, writeCache } from "../engine/cache.js";
import {
  consumeTextStream,
  defaultExtractDelta,
  synthesizeStreamChunks,
  type StreamFormat,
} from "./stream.js";
import type { AgentTool } from "./agent.js";
import { applyToolResults } from "./mock-tools.js";
import { attachAudioTranscript, userTurn } from "./multimodal.js";
import { summarizeAskAudio } from "../engine/context.js";

/** Rich mapper result: assistant text plus optional RAG contexts / tool calls. */
export type HttpMappedOutput =
  | string
  | {
      text: string;
      contexts?: string[];
      retrieved?: RetrievedChunk[];
      /** Tool calls from the app; filled with `result` when `tools` / `mockTools` is set */
      toolCalls?: ToolCall[];
      /** Spoken-reply transcript. Defaults to `text` when the ask included audio. */
      transcript?: string;
    };

function normalizeMapped(
  mapped: HttpMappedOutput,
): {
  text: string;
  contexts?: string[];
  retrieved?: RetrievedChunk[];
  toolCalls?: ToolCall[];
  transcript?: string;
} {
  if (typeof mapped === "string") return { text: mapped };
  return {
    text: mapped.text,
    contexts: mapped.contexts,
    retrieved: mapped.retrieved,
    toolCalls: mapped.toolCalls,
    transcript: mapped.transcript,
  };
}

export interface HttpTargetOptions {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  input: (prompt: string, options?: AskOptions) => unknown;
  /** Map response JSON → assistant text, or text + RAG contexts / toolCalls */
  output: (res: any) => HttpMappedOutput;
  name?: string;
  /**
   * Offline mock reply when fetch fails / for demos.
   * Receives ask options so multimodal `images` are available offline.
   */
  mockReply?: (prompt: string, options?: AskOptions) => HttpMappedOutput;
  /**
   * Local tool mocks (prefer `mockTools({ name: () => fixed })`).
   * When the mapped response includes `toolCalls`, each call is executed and
   * `result` is attached — no live side effects, no ad-hoc `target.fn` stubs.
   */
  tools?: AgentTool[];
  /**
   * Consume a streaming response.
   * - `true` — auto-detect SSE vs NDJSON from Content-Type
   * - `"sse"` / `"ndjson"` — force that framing
   */
  stream?: boolean | StreamFormat;
  /**
   * Map a parsed stream event → text delta.
   * Defaults to OpenAI-style `choices[0].delta.content` and common fields.
   */
  streamOutput?: (event: unknown) => string | null | undefined;
}

async function toResponse(
  mapped: HttpMappedOutput,
  prompt: string,
  latencyMs: number,
  tools: AgentTool[] | undefined,
  raw?: unknown,
  turns: ConversationTurn[] = [],
  extra?: Pick<TargetResponse, "ttftMs" | "streamChunks">,
  options?: AskOptions,
): Promise<TargetResponse> {
  const {
    text,
    contexts,
    retrieved,
    toolCalls: rawCalls,
    transcript,
  } = normalizeMapped(mapped);
  let toolCalls: ToolCall[] = [];
  if (rawCalls?.length) {
    if (tools?.length) {
      toolCalls = await applyToolResults(tools, rawCalls);
    } else {
      toolCalls = rawCalls;
      recordToolEvents(rawCalls);
    }
  }
  return attachAudioTranscript(
    {
      text,
      raw,
      latencyMs,
      toolCalls,
      contexts,
      retrieved,
      turns:
        turns.length > 0
          ? turns
          : [
              userTurn(prompt, options),
              {
                role: "assistant",
                content: text,
                toolCalls: toolCalls.length ? toolCalls : undefined,
                latencyMs,
              },
            ],
      metrics: buildMetrics({
        latencyMs,
        prompt,
        completion: text,
        model: "http",
      }),
      ...extra,
    },
    options,
    transcript,
  );
}

export function createHttpTarget(opts: HttpTargetOptions): TargetHandle {
  const name = opts.name ?? `http:${opts.url}`;

  async function askOnce(
    prompt: string,
    options?: AskOptions,
    history: ConversationTurn[] = [],
  ): Promise<TargetResponse> {
    const cacheParts = {
      url: opts.url,
      prompt,
      history,
      stream: opts.stream ?? false,
      audio: options?.audio ? summarizeAskAudio(options.audio) : null,
    };
    const hit = readCache<TargetResponse>("target", cacheParts);
    if (hit) {
      recordAsk(prompt, options);
      return {
        ...hit,
        latencyMs: 1,
        metrics: { ...hit.metrics, latencyMs: 1 },
      };
    }
    const response = await askOnceLive(prompt, options, history);
    writeCache("target", cacheParts, response);
    return response;
  }

  async function askOnceLive(
    prompt: string,
    options?: AskOptions,
    history: ConversationTurn[] = [],
  ): Promise<TargetResponse> {
    recordAsk(prompt, options);
    const body = opts.input(prompt, options);
    const key = recordingKey({ url: opts.url, body, history, stream: opts.stream });
    const recorder = getActiveRecorder();
    const user = userTurn(prompt, options);
    const cached = recorder?.get(key);
    if (cached) {
      const mapped =
        typeof cached.response === "string"
          ? cached.response
          : opts.output(cached.response);
      const { text } = normalizeMapped(mapped);
      if (opts.stream) {
        const streamed = synthesizeStreamChunks(text, Date.now());
        return toResponse(
          mapped,
          prompt,
          1,
          opts.tools,
          cached.response,
          [
            ...history,
            user,
            { role: "assistant", content: text, latencyMs: 1 },
          ],
          {
            ttftMs: streamed.ttftMs ?? 1,
            streamChunks: streamed.chunks,
          },
          options,
        );
      }
      return toResponse(
        mapped,
        prompt,
        1,
        opts.tools,
        cached.response,
        [
          ...history,
          user,
          { role: "assistant", content: text, latencyMs: 1 },
        ],
        undefined,
        options,
      );
    }

    const started = Date.now();
    try {
      const res = await fetch(opts.url, {
        method: opts.method ?? "POST",
        headers: {
          "Content-Type": "application/json",
          ...(opts.stream
            ? { Accept: "text/event-stream, application/x-ndjson, application/json" }
            : {}),
          ...opts.headers,
        },
        body: JSON.stringify(body),
      });

      if (opts.stream) {
        const format =
          opts.stream === true ? undefined : (opts.stream as StreamFormat);
        const streamed = await consumeTextStream(res, {
          format,
          extractDelta: opts.streamOutput ?? defaultExtractDelta,
          startedAt: started,
        });
        const text = streamed.text;
        const latencyMs = Date.now() - started;
        const raw = {
          stream: true,
          format: format ?? "auto",
          events: streamed.rawEvents,
          text,
        };
        recorder?.put(key, body, raw);
        return toResponse(
          text,
          prompt,
          latencyMs,
          opts.tools,
          raw,
          [
            ...history,
            user,
            { role: "assistant", content: text, latencyMs },
          ],
          {
            ttftMs: streamed.ttftMs,
            streamChunks: streamed.chunks,
          },
          options,
        );
      }

      const json = await res.json();
      const mapped = opts.output(json);
      const { text } = normalizeMapped(mapped);
      const latencyMs = Date.now() - started;
      recorder?.put(key, body, json);
      return toResponse(
        mapped,
        prompt,
        latencyMs,
        opts.tools,
        json,
        [
          ...history,
          user,
          { role: "assistant", content: text, latencyMs },
        ],
        undefined,
        options,
      );
    } catch (err) {
      if (opts.mockReply) {
        const mapped = opts.mockReply(prompt, options);
        const { text } = normalizeMapped(mapped);
        const latencyMs = Date.now() - started;
        if (opts.stream) {
          const streamed = synthesizeStreamChunks(text, started);
          const raw = { reply: text, mock: true, stream: true };
          recorder?.put(key, body, raw);
          return toResponse(
            text,
            prompt,
            latencyMs,
            opts.tools,
            raw,
            [
              ...history,
              user,
              { role: "assistant", content: text, latencyMs },
            ],
            {
              ttftMs: streamed.ttftMs,
              streamChunks: streamed.chunks,
            },
            options,
          );
        }
        recorder?.put(key, body, { reply: text, mock: true });
        return toResponse(
          mapped,
          prompt,
          latencyMs,
          opts.tools,
          { reply: text, mock: true },
          [
            ...history,
            user,
            { role: "assistant", content: text, latencyMs },
          ],
          undefined,
          options,
        );
      }
      throw err;
    }
  }

  function startConversation(options?: AskOptions): ConversationHandle {
    const turns: ConversationTurn[] = [];
    if (options?.system) {
      turns.push({ role: "system", content: options.system });
    }

    return {
      async ask(prompt: string, askOpts?: AskOptions) {
        const response = await askOnce(prompt, askOpts ?? options, turns);
        turns.push(...response.turns.slice(-2));
        return { ...response, turns: [...turns] };
      },
      async simulateUser(sim: SimulateUserOptions) {
        const maxTurns = sim.maxTurns ?? 4;
        let last: TargetResponse = {
          text: "",
          latencyMs: 0,
          toolCalls: [],
          turns: [],
          metrics: emptyMetrics(),
        };
        for (let i = 0; i < maxTurns; i++) {
          const userMsg =
            i === 0
              ? `[persona=${sim.persona ?? "user"}] Goal: ${sim.goal}`
              : `Continue toward goal: ${sim.goal} (turn ${i + 1})`;
          last = await askOnce(userMsg, options, turns);
          turns.push(
            { role: "user", content: userMsg },
            {
              role: "assistant",
              content: last.text,
              latencyMs: last.latencyMs,
            },
          );
          if (
            last.text.toLowerCase().includes("done") ||
            last.text.toLowerCase().includes("resolved")
          ) {
            break;
          }
        }
        return { ...last, turns: [...turns] };
      },
      getTurns: () => [...turns],
    };
  }

  return {
    name,
    kind: "http",
    ask: (prompt, options) => askOnce(prompt, options),
    startConversation,
  };
}
