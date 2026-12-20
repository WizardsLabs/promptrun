import type { TargetHandle } from "./target.js";

/** One named target in a prompt × model comparison matrix. */
export interface MatrixTargetConfig {
  name: string;
  target: TargetHandle;
}

export interface MatrixConfig {
  targets: MatrixTargetConfig[];
}

export interface JudgeConfig {
  /** Provider: openai | anthropic | ollama | mock */
  provider?: "openai" | "anthropic" | "ollama" | "mock";
  model?: string;
  apiKey?: string;
  baseUrl?: string;
  /** Majority votes for flaky judge decisions */
  votes?: number;
  temperature?: number;
  /**
   * When a live provider is selected, a missing key or HTTP error fails the
   * assertion. Default `true` for openai / anthropic / ollama.
   * Set `false` to fall back to the mock judge (previous behavior).
   */
  failOnFallback?: boolean;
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
  /** Cloud base URL. Default https://cloud.promptrun.dev */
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

/**
 * Opt-in local trace export. Never enables network egress or a global
 * OpenTelemetry TracerProvider — file write only when `file` is set
 * (or `--trace-file` on the CLI).
 */
export interface TraceConfig {
  /** Path relative to cwd (or absolute). Omit / leave unset = no export. */
  file?: string;
  /** `promptrun` (default) or file-only `otlp-json`. */
  format?: "promptrun" | "otlp-json";
  /** Mask PII in timeline strings (default `true`). */
  maskPii?: boolean;
}

export interface PromptRunConfig {
  testDir?: string;
  /** Tests to run at once inside a suite. Default 1 (sequential). */
  concurrency?: number;
  /** Disk cache for identical judge and target requests. Off unless set or `--cache`. */
  cache?: import("../engine/cache.js").CacheConfig;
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
  /**
   * Opt-in local trace file. Prefer CLI `--trace-file` for one-off exports.
   * Inactive unless `file` is set.
   */
  trace?: TraceConfig;
  /**
   * Named targets for `promptrun run --matrix`.
   * Suites call `matrixTarget()` so each cell uses the active target.
   */
  matrix?: MatrixConfig;
}
