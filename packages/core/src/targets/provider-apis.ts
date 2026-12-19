import type { ConversationTurn, ToolCall } from "../types/run-result.js";

export type ProviderApi = "openai" | "anthropic" | "google" | "groq" | "azure";

export interface ProviderChatResult {
  text: string;
  toolCalls: ToolCall[];
  raw: unknown;
  promptTokens?: number;
  completionTokens?: number;
}

export function defaultProviderModel(api: ProviderApi): string {
  switch (api) {
    case "anthropic":
      return "claude-3-5-haiku-latest";
    case "google":
      return "gemini-2.0-flash";
    case "groq":
      return "llama-3.3-70b-versatile";
    case "azure":
      return "gpt-4o-mini";
    default:
      return "gpt-4o-mini";
  }
}

export function defaultProviderBaseUrl(api: ProviderApi): string | undefined {
  switch (api) {
    case "anthropic":
      return "https://api.anthropic.com";
    case "google":
      return "https://generativelanguage.googleapis.com/v1beta";
    case "groq":
      return "https://api.groq.com/openai/v1";
    case "azure":
      return undefined;
    default:
      return "https://api.openai.com/v1";
  }
}

export function resolveProviderApiKey(
  api: ProviderApi,
  explicit?: string,
): string | undefined {
  if (explicit) return explicit;
  switch (api) {
    case "anthropic":
      return process.env.ANTHROPIC_API_KEY;
    case "google":
      return process.env.GOOGLE_API_KEY ?? process.env.GEMINI_API_KEY;
    case "groq":
      return process.env.GROQ_API_KEY;
    case "azure":
      return process.env.AZURE_OPENAI_API_KEY;
    default:
      return process.env.OPENAI_API_KEY;
  }
}

export function isOpenAiCompatible(api: ProviderApi): boolean {
  return api === "openai" || api === "groq" || api === "azure";
}

function anthropicMessages(messages: ConversationTurn[]): {
  system?: string;
  messages: Array<Record<string, unknown>>;
} {
  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n");
  const out: Array<Record<string, unknown>> = [];
  for (const m of messages) {
    if (m.role === "system") continue;
    if (m.role === "tool") {
      const call = m.toolCalls?.[0];
      out.push({
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: call?.id ?? call?.name ?? "tool_call",
            content: m.content,
          },
        ],
      });
      continue;
    }
    if (m.role === "assistant" && m.toolCalls?.length) {
      out.push({
        role: "assistant",
        content: [
          ...(m.content ? [{ type: "text", text: m.content }] : []),
          ...m.toolCalls.map((call) => ({
            type: "tool_use",
            id: call.id ?? call.name,
            name: call.name,
            input: call.arguments ?? {},
          })),
        ],
      });
      continue;
    }
    out.push({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content,
    });
  }
  return { system: system || undefined, messages: out };
}

function googleContents(messages: ConversationTurn[]): {
  systemInstruction?: { parts: Array<{ text: string }> };
  contents: Array<Record<string, unknown>>;
} {
  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n");
  const contents: Array<Record<string, unknown>> = [];
  for (const m of messages) {
    if (m.role === "system") continue;
    contents.push({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    });
  }
  return {
    systemInstruction: system ? { parts: [{ text: system }] } : undefined,
    contents,
  };
}

function parseToolCalls(
  calls: Array<{ id?: string; name?: string; arguments?: unknown }>,
): ToolCall[] {
  return calls.map((call, i) => {
    let args: Record<string, unknown> = {};
    if (call.arguments && typeof call.arguments === "object") {
      args = call.arguments as Record<string, unknown>;
    } else if (typeof call.arguments === "string") {
      try {
        args = JSON.parse(call.arguments) as Record<string, unknown>;
      } catch {
        args = { raw: call.arguments };
      }
    }
    const name = call.name ?? "tool";
    return { id: call.id ?? `call_${i}_${name}`, name, arguments: args };
  });
}

/** Fetch-based Anthropic Messages or Google generateContent. No vendor SDK. */
export async function completeNativeChat(opts: {
  api: "anthropic" | "google";
  model: string;
  apiKey: string;
  baseUrl: string;
  messages: ConversationTurn[];
  temperature?: number;
  maxTokens?: number;
  tools?: Array<{
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  }>;
}): Promise<ProviderChatResult> {
  if (opts.api === "anthropic") {
    const mapped = anthropicMessages(opts.messages);
    const body: Record<string, unknown> = {
      model: opts.model,
      max_tokens: opts.maxTokens ?? 1024,
      temperature: opts.temperature ?? 0,
      messages: mapped.messages,
    };
    if (mapped.system) body.system = mapped.system;
    if (opts.tools?.length) {
      body.tools = opts.tools.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.parameters ?? { type: "object", properties: {} },
      }));
    }
    const res = await fetch(`${opts.baseUrl.replace(/\/$/, "")}/v1/messages`, {
      method: "POST",
      headers: {
        "x-api-key": opts.apiKey,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`provider HTTP ${res.status}`);
    const data = (await res.json()) as {
      content?: Array<{
        type?: string;
        text?: string;
        id?: string;
        name?: string;
        input?: Record<string, unknown>;
      }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const blocks = data.content ?? [];
    const text = blocks
      .filter((b) => b.type === "text")
      .map((b) => b.text ?? "")
      .join("");
    const toolCalls = parseToolCalls(
      blocks
        .filter((b) => b.type === "tool_use")
        .map((b) => ({ id: b.id, name: b.name, arguments: b.input })),
    );
    return {
      text,
      toolCalls,
      raw: data,
      promptTokens: data.usage?.input_tokens,
      completionTokens: data.usage?.output_tokens,
    };
  }

  const mapped = googleContents(opts.messages);
  const body: Record<string, unknown> = {
    contents: mapped.contents,
    generationConfig: {
      temperature: opts.temperature ?? 0,
      ...(opts.maxTokens ? { maxOutputTokens: opts.maxTokens } : {}),
    },
  };
  if (mapped.systemInstruction) body.systemInstruction = mapped.systemInstruction;
  if (opts.tools?.length) {
    body.tools = [
      {
        functionDeclarations: opts.tools.map((t) => ({
          name: t.name,
          description: t.description,
          parameters: t.parameters ?? { type: "object", properties: {} },
        })),
      },
    ];
  }
  const url =
    `${opts.baseUrl.replace(/\/$/, "")}/models/${encodeURIComponent(opts.model)}:generateContent` +
    `?key=${encodeURIComponent(opts.apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`provider HTTP ${res.status}`);
  const data = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          text?: string;
          functionCall?: { name?: string; args?: Record<string, unknown> };
        }>;
      };
    }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  };
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const text = parts.map((p) => p.text ?? "").join("");
  const toolCalls = parseToolCalls(
    parts
      .filter((p) => p.functionCall)
      .map((p) => ({
        name: p.functionCall?.name,
        arguments: p.functionCall?.args,
      })),
  );
  return {
    text,
    toolCalls,
    raw: data,
    promptTokens: data.usageMetadata?.promptTokenCount,
    completionTokens: data.usageMetadata?.candidatesTokenCount,
  };
}
