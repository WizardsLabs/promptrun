import type {
  AskOptions,
  ConversationHandle,
  SimulateUserOptions,
  TargetHandle,
  TargetResponse,
} from "../types/target.js";
import type { ConversationTurn, ToolCall } from "../types/run-result.js";
import { buildMetrics, emptyMetrics, estimateTokens } from "../engine/metrics.js";
import { recordAsk } from "../engine/context.js";
import { getActiveRecorder, recordingKey } from "../record/index.js";
import { readCache, writeCache } from "../engine/cache.js";
import { consumeTextStream, synthesizeStreamChunks } from "./stream.js";
import {
  askImageToUrl,
  attachAudioTranscript,
  userTurn,
  withAskAudio,
  withAskImages,
} from "./multimodal.js";
import { normalizeAskAudio, summarizeAskAudio } from "../engine/context.js";
import {
  completeNativeChat,
  defaultProviderBaseUrl,
  defaultProviderModel,
  resolveProviderApiKey,
  type ProviderApi,
} from "./provider-apis.js";

export type { ProviderApi } from "./provider-apis.js";

export type ProviderMockReply =
  | string
  | { text: string; toolCalls?: ToolCall[] };

export interface ProviderTargetOptions {
  name?: string;
  /** Chat API shape. Default `openai`. `groq` and `azure` reuse chat completions. */
  api?: ProviderApi;
  model?: string;
  apiKey?: string;
  baseUrl?: string;
  system?: string;
  /**
   * Offline mock when no key / fetch fails. May return tool calls for agent loops.
   * Third arg is the ask options (incl. multimodal `images`).
   */
  mockReply?: (
    prompt: string,
    history: ConversationTurn[],
    options?: AskOptions,
  ) => ProviderMockReply;
  /** Request OpenAI-compatible SSE streaming (`stream: true`) */
  stream?: boolean;
}

function mockDefault(prompt: string): string {
  const p = prompt.toLowerCase();
  if (p.includes("refund") || p.includes("return")) {
    return "You can request a refund within 30 days with your receipt. Our refund policy covers unused items.";
  }
  return `Mock assistant reply to: ${prompt.slice(0, 120)}`;
}

function resolveMock(
  mockReply: ProviderTargetOptions["mockReply"],
  prompt: string,
  messages: ConversationTurn[],
  options?: AskOptions,
): { text: string; toolCalls: ToolCall[] } {
  const raw = (mockReply ?? ((p) => mockDefault(p)))(
    prompt,
    messages,
    options,
  );
  if (typeof raw === "string") {
    return { text: raw, toolCalls: [] };
  }
  return { text: raw.text, toolCalls: raw.toolCalls ?? [] };
}

/** Map PromptRun turns to OpenAI-compatible chat messages (incl. tool rounds + images). */
function audioFormat(mimeType?: string): string {
  const mime = (mimeType ?? "audio/wav").toLowerCase();
  if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
  if (mime.includes("wav")) return "wav";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("webm")) return "webm";
  return "wav";
}

function audioBase64(clip: { base64?: string }): string | undefined {
  if (!clip.base64) return undefined;
  return clip.base64.startsWith("data:")
    ? clip.base64.slice(clip.base64.indexOf(",") + 1)
    : clip.base64;
}

export function toOpenAiMessages(
  messages: ConversationTurn[],
  options?: AskOptions,
): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  for (const m of messages) {
    if (m.role === "tool") {
      const call = m.toolCalls?.[0];
      out.push({
        role: "tool",
        content: m.content,
        tool_call_id: call?.id ?? call?.name ?? "tool_call",
      });
      continue;
    }
    if (m.role === "assistant" && m.toolCalls?.length) {
      out.push({
        role: "assistant",
        content: m.content || null,
        tool_calls: m.toolCalls.map((tc, i) => ({
          id: tc.id ?? `call_${i}_${tc.name}`,
          type: "function",
          function: {
            name: tc.name,
            arguments: JSON.stringify(tc.arguments ?? {}),
          },
        })),
      });
      continue;
    }
    const isLastUser =
      m.role === "user" &&
      messages.slice(messages.indexOf(m) + 1).every((later) => later.role !== "user");
    const clips = isLastUser ? normalizeAskAudio(options?.audio) : [];
    if (m.role === "user" && (m.images?.length || clips.length)) {
      const parts: Array<Record<string, unknown>> = [
        { type: "text", text: m.content },
      ];
      for (const img of m.images ?? []) {
        const url = askImageToUrl(img);
        if (url) {
          parts.push({ type: "image_url", image_url: { url } });
        }
      }
      for (const clip of clips) {
        const data = audioBase64(clip);
        if (!data) continue;
        parts.push({
          type: "input_audio",
          input_audio: { data, format: audioFormat(clip.mimeType) },
        });
      }
      out.push({ role: "user", content: parts });
      continue;
    }
    out.push({ role: m.role, content: m.content });
  }
  return out;
}

export function createProviderTarget(opts: ProviderTargetOptions = {}): TargetHandle {
  const name = opts.name ?? "provider";
  const api: ProviderApi = opts.api ?? "openai";
  const model = opts.model ?? defaultProviderModel(api);
  const baseUrl = opts.baseUrl ?? defaultProviderBaseUrl(api) ?? "";

  function mockResponse(
    messages: ConversationTurn[],
    started: number,
    recorder: ReturnType<typeof getActiveRecorder>,
    key: string,
    options?: AskOptions,
  ): TargetResponse {
    const lastUser =
      messages.filter((m) => m.role === "user").at(-1)?.content ?? "";
    const { text, toolCalls } = resolveMock(
      opts.mockReply,
      lastUser,
      messages,
      options,
    );
    const latencyMs = Date.now() - started;
    const streamed = opts.stream
      ? synthesizeStreamChunks(text, started)
      : undefined;
    const payload = {
      text,
      toolCalls,
      mock: true,
      stream: Boolean(opts.stream),
    };
    recorder?.put(key, messages, payload);
    return {
      text,
      raw: payload,
      latencyMs,
      toolCalls,
      turns: messages.concat([
        {
          role: "assistant",
          content: text,
          toolCalls: toolCalls.length ? toolCalls : undefined,
          latencyMs,
        },
      ]),
      metrics: buildMetrics({
        latencyMs,
        prompt: messages.map((m) => m.content).join("\n"),
        completion: text,
        model: "mock",
      }),
      ttftMs: streamed?.ttftMs,
      streamChunks: streamed?.chunks,
    };
  }

  async function chat(
    messages: ConversationTurn[],
    options?: AskOptions,
  ): Promise<TargetResponse> {
    const cacheParts = {
      api,
      model,
      baseUrl,
      messages,
      tools: options?.tools ?? null,
      stream: Boolean(opts.stream),
      audio: options?.audio ? summarizeAskAudio(options.audio) : null,
    };
    const hit = readCache<TargetResponse>("target", cacheParts);
    if (hit) {
      return {
        ...hit,
        latencyMs: 1,
        metrics: { ...hit.metrics, latencyMs: 1 },
      };
    }
    const response = attachAudioTranscript(
      await chatLive(messages, options),
      options,
    );
    writeCache("target", cacheParts, response);
    return response;
  }

  async function chatLive(
    messages: ConversationTurn[],
    options?: AskOptions,
  ): Promise<TargetResponse> {
    const key = recordingKey({ model, messages, options, stream: opts.stream });
    const recorder = getActiveRecorder();
    const cached = recorder?.get(key);
    if (cached && typeof cached.response === "object" && cached.response) {
      const r = cached.response as {
        text: string;
        toolCalls?: ToolCall[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const streamed = opts.stream
        ? synthesizeStreamChunks(r.text, Date.now())
        : undefined;
      return {
        text: r.text,
        raw: cached.response,
        latencyMs: 1,
        toolCalls: r.toolCalls ?? [],
        turns: messages.concat([
          { role: "assistant", content: r.text, toolCalls: r.toolCalls, latencyMs: 1 },
        ]),
        metrics: buildMetrics({
          latencyMs: 1,
          prompt: messages.map((m) => m.content).join("\n"),
          completion: r.text,
          model,
          promptTokens: r.usage?.prompt_tokens,
          completionTokens: r.usage?.completion_tokens,
        }),
        ttftMs: streamed?.ttftMs ?? (opts.stream ? 1 : undefined),
        streamChunks: streamed?.chunks,
      };
    }

    const apiKey = resolveProviderApiKey(api, opts.apiKey);
    const started = Date.now();

    if (!apiKey || (api === "azure" && !baseUrl)) {
      return mockResponse(messages, started, recorder, key, options);
    }

    if (api === "anthropic" || api === "google") {
      try {
        const native = await completeNativeChat({
          api,
          model,
          apiKey,
          baseUrl,
          messages,
          temperature: options?.temperature,
          maxTokens: options?.maxTokens,
          tools: options?.tools,
        });
        const latencyMs = Date.now() - started;
        const streamed = opts.stream
          ? synthesizeStreamChunks(native.text, started)
          : undefined;
        const payload = {
          text: native.text,
          toolCalls: native.toolCalls,
          usage: {
            prompt_tokens: native.promptTokens,
            completion_tokens: native.completionTokens,
          },
        };
        recorder?.put(key, messages, payload);
        return {
          text: native.text,
          raw: native.raw,
          latencyMs,
          toolCalls: native.toolCalls,
          turns: messages.concat([
            {
              role: "assistant",
              content: native.text,
              toolCalls: native.toolCalls.length ? native.toolCalls : undefined,
              latencyMs,
            },
          ]),
          metrics: buildMetrics({
            latencyMs,
            prompt: messages.map((m) => m.content).join("\n"),
            completion: native.text,
            model,
            promptTokens: native.promptTokens,
            completionTokens: native.completionTokens,
          }),
          ttftMs: streamed?.ttftMs,
          streamChunks: streamed?.chunks,
        };
      } catch {
        return mockResponse(messages, started, recorder, key, options);
      }
    }

    const body: Record<string, unknown> = {
      model,
      messages: toOpenAiMessages(messages, options),
      temperature: options?.temperature ?? 0,
      max_tokens: options?.maxTokens,
      stream: Boolean(opts.stream),
    };
    if (options?.tools?.length) {
      body.tools = options.tools.map((t) => ({
        type: "function",
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters ?? { type: "object", properties: {} },
        },
      }));
    }

    try {
      const chatUrl =
        api === "azure"
          ? `${baseUrl.replace(/\/$/, "")}/chat/completions${
              baseUrl.includes("api-version") ? "" : "?api-version=2024-10-21"
            }`
          : `${baseUrl}/chat/completions`;
      const res = await fetch(chatUrl, {
        method: "POST",
        headers: {
          ...(api === "azure"
            ? { "api-key": apiKey }
            : { Authorization: `Bearer ${apiKey}` }),
          "Content-Type": "application/json",
          ...(opts.stream ? { Accept: "text/event-stream" } : {}),
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`provider HTTP ${res.status}`);

      if (opts.stream) {
        const streamed = await consumeTextStream(res, {
          format: "sse",
          startedAt: started,
        });
        const latencyMs = Date.now() - started;
        const text = streamed.text;
        const payload = {
          text,
          toolCalls: [] as ToolCall[],
          stream: true,
          events: streamed.rawEvents,
        };
        recorder?.put(key, messages, payload);
        return {
          text,
          raw: payload,
          latencyMs,
          toolCalls: [],
          turns: messages.concat([
            { role: "assistant", content: text, latencyMs },
          ]),
          metrics: buildMetrics({
            latencyMs,
            prompt: messages.map((m) => m.content).join("\n"),
            completion: text,
            model,
            promptTokens: estimateTokens(
              messages.map((m) => m.content).join("\n"),
            ),
            completionTokens: estimateTokens(text),
          }),
          ttftMs: streamed.ttftMs,
          streamChunks: streamed.chunks,
        };
      }

      const latencyMs = Date.now() - started;
      const data = (await res.json()) as {
        choices?: Array<{
          message?: {
            content?: string | null;
            tool_calls?: Array<{
              id?: string;
              function: { name: string; arguments: string };
            }>;
          };
        }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const msg = data.choices?.[0]?.message;
      const text = msg?.content ?? "";
      const toolCalls: ToolCall[] = (msg?.tool_calls ?? []).map((tc, i) => {
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(tc.function.arguments) as Record<string, unknown>;
        } catch {
          args = { raw: tc.function.arguments };
        }
        return {
          id: tc.id ?? `call_${i}_${tc.function.name}`,
          name: tc.function.name,
          arguments: args,
        };
      });
      const payload = {
        text,
        toolCalls,
        usage: data.usage,
      };
      recorder?.put(key, messages, payload);
      return {
        text,
        raw: data,
        latencyMs,
        toolCalls,
        turns: messages.concat([
          {
            role: "assistant",
            content: text,
            toolCalls: toolCalls.length ? toolCalls : undefined,
            latencyMs,
          },
        ]),
        metrics: buildMetrics({
          latencyMs,
          prompt: messages.map((m) => m.content).join("\n"),
          completion: text,
          model,
          promptTokens: data.usage?.prompt_tokens ?? estimateTokens(
            messages.map((m) => m.content).join("\n"),
          ),
          completionTokens:
            data.usage?.completion_tokens ?? estimateTokens(text),
        }),
      };
    } catch {
      return mockResponse(messages, started, recorder, key, options);
    }
  }

  async function ask(prompt: string, options?: AskOptions): Promise<TargetResponse> {
    recordAsk(prompt, options);
    if (options?.messages?.length) {
      return chat(
        withAskAudio(
          withAskImages(options.messages, options.images),
          options.audio,
        ),
        options,
      );
    }
    const messages: ConversationTurn[] = [];
    const system = options?.system ?? opts.system;
    if (system) messages.push({ role: "system", content: system });
    messages.push(userTurn(prompt, options));
    return chat(messages, options);
  }

  function startConversation(options?: AskOptions): ConversationHandle {
    const turns: ConversationTurn[] = [];
    const system = options?.system ?? opts.system;
    if (system) turns.push({ role: "system", content: system });

    return {
      async ask(prompt, askOpts) {
        const merged = askOpts ?? options;
        recordAsk(prompt, merged);
        turns.push(userTurn(prompt, merged));
        const response = await chat([...turns], merged);
        const assistant = response.turns.at(-1);
        if (assistant) turns.push(assistant);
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
              : `Continue toward: ${sim.goal}`;
          turns.push({ role: "user", content: userMsg });
          last = await chat([...turns], options);
          const assistant = last.turns.at(-1);
          if (assistant) turns.push(assistant);
        }
        return { ...last, turns: [...turns] };
      },
      getTurns: () => [...turns],
    };
  }

  return { name, kind: "provider", ask, startConversation };
}
