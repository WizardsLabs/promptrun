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
import { askImageToUrl, userTurn, withAskImages } from "./multimodal.js";

export type ProviderMockReply =
  | string
  | { text: string; toolCalls?: ToolCall[] };

export interface ProviderTargetOptions {
  name?: string;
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
export function toOpenAiMessages(
  messages: ConversationTurn[],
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
    if (m.role === "user" && m.images?.length) {
      const parts: Array<Record<string, unknown>> = [
        { type: "text", text: m.content },
      ];
      for (const img of m.images) {
        const url = askImageToUrl(img);
        if (url) {
          parts.push({ type: "image_url", image_url: { url } });
        }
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
  const model = opts.model ?? "gpt-4o-mini";
  const baseUrl = opts.baseUrl ?? "https://api.openai.com/v1";

  async function chat(
    messages: ConversationTurn[],
    options?: AskOptions,
  ): Promise<TargetResponse> {
    const key = recordingKey({ model, messages, options });
    const recorder = getActiveRecorder();
    const cached = recorder?.get(key);
    if (cached && typeof cached.response === "object" && cached.response) {
      const r = cached.response as {
        text: string;
        toolCalls?: ToolCall[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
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
      };
    }

    const apiKey = opts.apiKey ?? process.env.OPENAI_API_KEY;
    const started = Date.now();
    const lastUser =
      messages.filter((m) => m.role === "user").at(-1)?.content ?? "";

    if (!apiKey) {
      const { text, toolCalls } = resolveMock(
        opts.mockReply,
        lastUser,
        messages,
        options,
      );
      const latencyMs = Date.now() - started;
      const payload = { text, toolCalls, mock: true };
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
      };
    }

    const body: Record<string, unknown> = {
      model,
      messages: toOpenAiMessages(messages),
      temperature: options?.temperature ?? 0,
      max_tokens: options?.maxTokens,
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
        },
        body: JSON.stringify(body),
      });
      const latencyMs = Date.now() - started;
      if (!res.ok) throw new Error(`provider HTTP ${res.status}`);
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
      const { text, toolCalls } = resolveMock(
        opts.mockReply,
        lastUser,
        messages,
        options,
      );
      const latencyMs = Date.now() - started;
      return {
        text,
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
      };
    }
  }

  async function ask(prompt: string, options?: AskOptions): Promise<TargetResponse> {
    recordAsk(prompt, options);
    if (options?.messages?.length) {
      return chat(withAskImages(options.messages, options.images), options);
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
