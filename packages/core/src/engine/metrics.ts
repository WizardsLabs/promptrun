import type { Metrics } from "../types/run-result.js";

/** USD prices per 1M tokens (prompt / completion). */
export interface ModelPrice {
  prompt: number;
  completion: number;
}

export type PriceTable = Record<string, ModelPrice>;

/** Built-in approximate USD prices per 1M tokens (prompt / completion). */
export const PRICE_TABLE: PriceTable = {
  "gpt-4o": { prompt: 2.5, completion: 10 },
  "gpt-4o-mini": { prompt: 0.15, completion: 0.6 },
  "gpt-4.1": { prompt: 2, completion: 8 },
  "gpt-4.1-mini": { prompt: 0.4, completion: 1.6 },
  "o3-mini": { prompt: 1.1, completion: 4.4 },
  "claude-3-5-sonnet": { prompt: 3, completion: 15 },
  "claude-3-5-haiku": { prompt: 0.8, completion: 4 },
  "claude-sonnet-4": { prompt: 3, completion: 15 },
  "claude-haiku-4": { prompt: 0.8, completion: 4 },
  /** Non-LLM / free cost markers used by targets */
  mock: { prompt: 0, completion: 0 },
  fn: { prompt: 0, completion: 0 },
  http: { prompt: 0, completion: 0 },
  default: { prompt: 1, completion: 3 },
};

/** Merge user overrides on top of the built-in table (overrides win). */
export function mergePriceTable(overrides?: PriceTable): PriceTable {
  if (!overrides || Object.keys(overrides).length === 0) {
    return { ...PRICE_TABLE };
  }
  return { ...PRICE_TABLE, ...overrides };
}

let activePriceTable: PriceTable | null = null;
const warnedUnknownModels = new Set<string>();

/** Active table for the current run (set by the runner from `config.prices`). */
export function setActivePriceTable(table: PriceTable | null): void {
  activePriceTable = table;
  warnedUnknownModels.clear();
}

export function getActivePriceTable(): PriceTable {
  return activePriceTable ?? PRICE_TABLE;
}

function resolvePriceKey(
  model: string,
  table: PriceTable,
): { key: string; matched: boolean } {
  const lower = model.toLowerCase();
  const key = Object.keys(table)
    .filter((k) => k !== "default" && lower.includes(k.toLowerCase()))
    .sort((a, b) => b.length - a.length)[0];
  if (key) return { key, matched: true };
  return { key: "default", matched: false };
}

function warnUnknownModel(model: string): void {
  const label = model.trim() || "(empty)";
  if (warnedUnknownModels.has(label)) return;
  warnedUnknownModels.add(label);
  console.warn(
    `[promptrun] Unknown model "${label}" — using default price. ` +
      `Add it under defineConfig({ prices: { "${label}": { prompt, completion } } }) ` +
      `(USD per 1M tokens).`,
  );
}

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

/**
 * Estimate USD cost from token counts.
 * Uses `table` when provided, otherwise the active run table / built-in `PRICE_TABLE`.
 * Warns once per unknown model name when falling back to `default`.
 */
export function estimateCostUsd(
  model: string,
  promptTokens: number,
  completionTokens: number,
  table?: PriceTable,
): number {
  const prices = table ?? getActivePriceTable();
  const { key, matched } = resolvePriceKey(model, prices);
  if (!matched) {
    warnUnknownModel(model);
  }
  const rate = prices[key] ?? prices.default ?? PRICE_TABLE.default!;
  return (promptTokens * rate.prompt + completionTokens * rate.completion) / 1_000_000;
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
  /** Optional price table; defaults to the active run table / PRICE_TABLE */
  prices?: PriceTable;
}): Metrics {
  const promptTokens = opts.promptTokens ?? estimateTokens(opts.prompt);
  const completionTokens = opts.completionTokens ?? estimateTokens(opts.completion);
  const costUsd = estimateCostUsd(
    opts.model ?? "default",
    promptTokens,
    completionTokens,
    opts.prices,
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
