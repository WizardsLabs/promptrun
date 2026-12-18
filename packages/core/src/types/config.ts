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

export interface PromptRunConfig {
  testDir?: string;
  judge?: JudgeConfig;
  defaults?: DefaultsConfig;
  budget?: BudgetConfig;
  cloud?: CloudConfig;
  reporters?: string[];
  plugins?: string[];
  recordDir?: string;
  resultsDir?: string;
}
