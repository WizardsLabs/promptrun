export interface JudgeConfig {
  /** Provider: openai | anthropic | ollama | mock */
  provider?: "openai" | "anthropic" | "ollama" | "mock";
  model?: string;
  apiKey?: string;
  baseUrl?: string;
  /** Majority votes for flaky judge decisions */
  votes?: number;
  temperature?: number;
}

export interface BudgetConfig {
  /** Abort the run if cumulative cost exceeds this USD amount */
  maxCostUsd?: number;
}

export interface DefaultsConfig {
  timeoutMs?: number;
  latencyMs?: number;
  tags?: string[];
  repeat?: number;
  /** Minimum pass rate across repeats to count as passed (else flaky/failed) */
  passRate?: number;
}

export interface CloudConfig {
  enabled?: boolean;
  projectId?: string;
  apiKey?: string;
  /** Cloud base URL, e.g. http://127.0.0.1:4320 */
  endpoint?: string;
  /** What to upload: none | results-only | full */
  upload?: "none" | "results-only" | "full";
}

/** Regression thresholds used with `promptrun run --baseline`. */
export interface BaselineConfig {
  /**
   * Max allowed absolute drop in pass rate (0–1).
   * Default `0` — any drop vs the baseline fails the gate.
   */
  maxPassRateDrop?: number;
  /**
   * Max allowed relative increase in total spend (app + judge).
   * Default `0` — any cost increase fails the gate.
   */
  maxCostIncrease?: number;
}

/** USD per 1M tokens for a model id (or substring match key). */
export interface ModelPriceConfig {
  prompt: number;
  completion: number;
}

export interface PromptRunConfig {
  testDir?: string;
  judge?: JudgeConfig;
  defaults?: DefaultsConfig;
  budget?: BudgetConfig;
  cloud?: CloudConfig;
  /** Defaults for `--baseline` pass-rate / cost gates */
  baseline?: BaselineConfig;
  reporters?: string[];
  plugins?: string[];
  recordDir?: string;
  resultsDir?: string;
  /**
   * Custom / updated model prices (USD per 1M tokens).
   * Merged over the built-in `PRICE_TABLE`; keys you set win.
   * Unknown models at estimate time warn and fall back to `default`.
   */
  prices?: Record<string, ModelPriceConfig>;
}
