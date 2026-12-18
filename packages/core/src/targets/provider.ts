import type {
  AskOptions,
  ConversationHandle,
  SimulateUserOptions,
  TargetHandle,
  TargetResponse,
} from "../types/target.js";
import type { ConversationTurn, ToolCall } from "../types/run-result.js";
import { buildMetrics, emptyMetrics, estimateTokens } from "../engine/metrics.js";
import { getActiveRecorder, recordingKey } from "../record/index.js";
import { consumeTextStream, synthesizeStreamChunks } from "./stream.js";

export type ProviderMockReply =
  | string
  | { text: string; toolCalls?: ToolCall[] };

export interface ProviderTargetOptions {
  name?: string;
  model?: string;
  apiKey?: string;
  baseUrl?: string;
  system?: string;
  /** Offline mock when no key / fetch fails. May return tool calls for agent loops. */
  mockReply?: (prompt: string, history: ConversationTurn[]) => ProviderMockReply;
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
): { text: string; toolCalls: ToolCall[] } {
  const raw = (mockReply ?? ((p) => mockDefault(p)))(prompt, messages);
  if (typeof raw === "string") {
    return { text: raw, toolCalls: [] };
  }
  return { text: raw.text, toolCalls: raw.toolCalls ?? [] };
}

/** Map PromptRun turns to OpenAI-compatible chat messages (incl. tool rounds). */
function toOpenAiMessages(messages: ConversationTurn[]): Array<Record<string, unknown>> {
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
    out.push({ role: m.role, content: m.content });
  }
  return out;
}

export function createProviderTarget(opts: ProviderTargetOptions = {}): TargetHandle {
  const name = opts.name ?? "provider";
  const model = opts.model ?? "gpt-4o-mini";
  const baseUrl = opts.baseUrl ?? "https://api.openai.com/v1";

  function mockResponse(
    messages: ConversationTurn[],
    started: number,
    recorder: ReturnType<typeof getActiveRecorder>,
    key: string,
  ): TargetResponse {
    const lastUser =
      messages.filter((m) => m.role === "user").at(-1)?.content ?? "";
    const { text, toolCalls } = resolveMock(opts.mockReply, lastUser, messages);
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

    const apiKey = opts.apiKey ?? process.env.OPENAI_API_KEY;
    const started = Date.now();

    if (!apiKey) {
      return mockResponse(messages, started, recorder, key);
    }

    const body: Record<string, unknown> = {
      model,
      messages: toOpenAiMessages(messages),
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
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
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
      return mockResponse(messages, started, recorder, key);
    }
  }

  async function ask(prompt: string, options?: AskOptions): Promise<TargetResponse> {
    if (options?.messages?.length) {
      return chat(options.messages, options);
    }
    const messages: ConversationTurn[] = [];
    const system = options?.system ?? opts.system;
    if (system) messages.push({ role: "system", content: system });
    messages.push({ role: "user", content: prompt });
    return chat(messages, options);
  }

  function startConversation(options?: AskOptions): ConversationHandle {
    const turns: ConversationTurn[] = [];
    const system = options?.system ?? opts.system;
    if (system) turns.push({ role: "system", content: system });

    return {
      async ask(prompt, askOpts) {
        turns.push({ role: "user", content: prompt });
        const response = await chat([...turns], askOpts ?? options);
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
