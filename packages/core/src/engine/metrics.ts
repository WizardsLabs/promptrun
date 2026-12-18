import type { Metrics } from "../types/run-result.js";

/** Approximate USD prices per 1M tokens (prompt / completion). */
export const PRICE_TABLE: Record<string, { prompt: number; completion: number }> = {
  "gpt-4o": { prompt: 2.5, completion: 10 },
  "gpt-4o-mini": { prompt: 0.15, completion: 0.6 },
  "gpt-4.1": { prompt: 2, completion: 8 },
  "gpt-4.1-mini": { prompt: 0.4, completion: 1.6 },
  "o3-mini": { prompt: 1.1, completion: 4.4 },
  "claude-3-5-sonnet": { prompt: 3, completion: 15 },
  "claude-3-5-haiku": { prompt: 0.8, completion: 4 },
  "claude-sonnet-4": { prompt: 3, completion: 15 },
  "claude-haiku-4": { prompt: 0.8, completion: 4 },
  mock: { prompt: 0, completion: 0 },
  default: { prompt: 1, completion: 3 },
};

export function emptyMetrics(partial?: Partial<Metrics>): Metrics {
  return {
    latencyMs: 0,
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    costUsd: 0,
    judgeCostUsd: 0,
    ...partial,
  };
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  // Rough heuristic: ~4 chars per token
  return Math.max(1, Math.ceil(text.length / 4));
}

export function estimateCostUsd(
  model: string,
  promptTokens: number,
  completionTokens: number,
): number {
  const lower = model.toLowerCase();
  // Prefer longest key match so "gpt-4o-mini" wins over "gpt-4o"
  const key = Object.keys(PRICE_TABLE)
    .filter((k) => k !== "default" && lower.includes(k.toLowerCase()))
    .sort((a, b) => b.length - a.length)[0];
  const prices = PRICE_TABLE[key ?? "default"] ?? PRICE_TABLE.default!;
  return (promptTokens * prices.prompt + completionTokens * prices.completion) / 1_000_000;
}

export function mergeMetrics(...parts: Metrics[]): Metrics {
  return parts.reduce(
    (acc, m) => ({
      latencyMs: acc.latencyMs + m.latencyMs,
      promptTokens: acc.promptTokens + m.promptTokens,
      completionTokens: acc.completionTokens + m.completionTokens,
      totalTokens: acc.totalTokens + m.totalTokens,
      costUsd: acc.costUsd + m.costUsd,
      judgeCostUsd: acc.judgeCostUsd + m.judgeCostUsd,
    }),
    emptyMetrics(),
  );
}

export function buildMetrics(opts: {
  latencyMs: number;
  prompt: string;
  completion: string;
  model?: string;
  promptTokens?: number;
  completionTokens?: number;
  judgeCostUsd?: number;
}): Metrics {
  const promptTokens = opts.promptTokens ?? estimateTokens(opts.prompt);
  const completionTokens = opts.completionTokens ?? estimateTokens(opts.completion);
  const costUsd = estimateCostUsd(
    opts.model ?? "default",
    promptTokens,
    completionTokens,
  );
  return {
    latencyMs: opts.latencyMs,
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    costUsd,
    judgeCostUsd: opts.judgeCostUsd ?? 0,
  };
}
