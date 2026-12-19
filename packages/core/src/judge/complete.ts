import type { JudgeConfig } from "../types/config.js";
import { estimateCostUsd, estimateTokens } from "../engine/metrics.js";

export function resolveProvider(cfg?: JudgeConfig): JudgeConfig["provider"] {
  if (cfg?.provider && cfg.provider !== "mock") return cfg.provider;
  if (cfg?.apiKey || process.env.OPENAI_API_KEY) return "openai";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (process.env.OLLAMA_HOST || process.env.OLLAMA_BASE_URL) return "ollama";
  return "mock";
}

/**
 * Live providers fail closed by default: a missing key or HTTP error fails
 * the assertion instead of silently scoring with the mock judge.
 * Set `failOnFallback: false` to restore the previous mock fallback.
 */
export function failClosed(cfg: JudgeConfig | undefined, provider: string): boolean {
  if (provider === "mock") return false;
  return cfg?.failOnFallback !== false;
}

export interface JudgeCompletion {
  content: string;
  costUsd: number;
  ok: boolean;
  error?: string;
}

/**
 * One chat completion against the configured judge provider.
 * Used by the criterion judge and by G-Eval (steps + scoring).
 */
export async function completeJudge(
  prompt: string,
  cfg: JudgeConfig,
  opts?: { json?: boolean; maxTokens?: number },
): Promise<JudgeCompletion> {
  const provider = resolveProvider(cfg);
  if (provider === "mock") {
    return { content: "", costUsd: 0, ok: false, error: "mock provider has no completion" };
  }
  if (provider === "openai") return completeOpenAI(prompt, cfg, opts);
  if (provider === "anthropic") return completeAnthropic(prompt, cfg, opts);
  return completeOllama(prompt, cfg);
}

async function completeOpenAI(
  prompt: string,
  cfg: JudgeConfig,
  opts?: { json?: boolean; maxTokens?: number },
): Promise<JudgeCompletion> {
  const apiKey = cfg.apiKey ?? process.env.OPENAI_API_KEY;
  if (!apiKey) return { content: "", costUsd: 0, ok: false, error: "no API key" };
  const model = cfg.model ?? "gpt-4o-mini";
  const baseUrl = cfg.baseUrl ?? "https://api.openai.com/v1";
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: cfg.temperature ?? 0,
        ...(opts?.json === false ? {} : { response_format: { type: "json_object" } }),
        ...(opts?.maxTokens ? { max_tokens: opts.maxTokens } : {}),
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) {
      return { content: "", costUsd: 0, ok: false, error: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const content = data.choices?.[0]?.message?.content ?? "";
    const pt = data.usage?.prompt_tokens ?? estimateTokens(prompt);
    const ct = data.usage?.completion_tokens ?? estimateTokens(content);
    return { content, costUsd: estimateCostUsd(model, pt, ct), ok: true };
  } catch (e) {
    return {
      content: "",
      costUsd: 0,
      ok: false,
      error: e instanceof Error ? e.message : "fetch failed",
    };
  }
}

async function completeAnthropic(
  prompt: string,
  cfg: JudgeConfig,
  opts?: { maxTokens?: number },
): Promise<JudgeCompletion> {
  const apiKey = cfg.apiKey ?? process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { content: "", costUsd: 0, ok: false, error: "no API key" };
  const model = cfg.model ?? "claude-3-5-haiku-latest";
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: opts?.maxTokens ?? 512,
        temperature: cfg.temperature ?? 0,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) {
      return { content: "", costUsd: 0, ok: false, error: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as {
      content?: Array<{ text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const content = data.content?.[0]?.text ?? "";
    return {
      content,
      costUsd: estimateCostUsd(
        model,
        data.usage?.input_tokens ?? estimateTokens(prompt),
        data.usage?.output_tokens ?? estimateTokens(content),
      ),
      ok: true,
    };
  } catch (e) {
    return {
      content: "",
      costUsd: 0,
      ok: false,
      error: e instanceof Error ? e.message : "fetch failed",
    };
  }
}

async function completeOllama(
  prompt: string,
  cfg: JudgeConfig,
): Promise<JudgeCompletion> {
  const baseUrl =
    cfg.baseUrl ??
    process.env.OLLAMA_BASE_URL ??
    process.env.OLLAMA_HOST ??
    "http://127.0.0.1:11434";
  const model = cfg.model ?? "llama3.2";
  try {
    const res = await fetch(`${baseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, stream: false, prompt }),
    });
    if (!res.ok) {
      return { content: "", costUsd: 0, ok: false, error: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as { response?: string };
    return { content: data.response ?? "", costUsd: 0, ok: true };
  } catch {
    return { content: "", costUsd: 0, ok: false, error: "ollama unavailable" };
  }
}

export function parseJudgeJson(content: string): {
  score?: number;
  passed?: boolean;
  rationale?: string;
} {
  try {
    const match = content.match(/\{[\s\S]*\}/);
      return JSON.parse(match?.[0] ?? (content || "{}")) as {
      score?: number;
      passed?: boolean;
      rationale?: string;
    };
  } catch {
    return {};
  }
}
