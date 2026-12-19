import type { JudgeConfig } from "../types/config.js";
import { mockJudgeScore } from "./mock.js";
import {
  completeJudge,
  failClosed,
  parseJudgeJson,
  resolveProvider,
} from "./complete.js";
import { readCache, writeCache } from "../engine/cache.js";

export interface GEvalOptions {
  /** Metric name shown on the assertion (e.g. "Correctness"). */
  name: string;
  /** What a good answer must satisfy. */
  criteria: string;
  /**
   * Evaluation steps. When omitted, a live judge generates them (one extra
   * call). The mock judge uses a fixed offline step list.
   */
  evaluationSteps?: string[];
  input?: string;
  expected?: string;
  /** Pass when score >= threshold. Default 0.5. */
  threshold?: number;
}

export interface GEvalResult {
  passed: boolean;
  score: number;
  rationale: string;
  costUsd: number;
  steps: string[];
  name: string;
  fallbackFailed?: boolean;
}

const DEFAULT_STEPS = [
  "Read the input, the actual output, and the expected output when present",
  "Check whether any fact in the actual output contradicts the criteria or the expected output",
  "Penalize omitted required detail",
  "Assign a score from 0 to 1",
];

/** Deterministic G-Eval score for the mock judge / offline CI. */
export function mockGEvalScore(
  actual: string,
  options: Pick<GEvalOptions, "criteria" | "evaluationSteps" | "input" | "expected">,
): number {
  const steps = options.evaluationSteps?.length
    ? options.evaluationSteps
    : DEFAULT_STEPS;
  const blob = [
    options.criteria,
    ...steps,
    options.input ? `INPUT: ${options.input}` : "",
    options.expected ? `EXPECTED: ${options.expected}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  let score = mockJudgeScore(actual, blob);
  if (options.expected) {
    const expectedTokens = options.expected
      .toLowerCase()
      .split(/\W+/)
      .filter((t) => t.length > 2);
    const actualLower = actual.toLowerCase();
    if (expectedTokens.length > 0) {
      const hits = expectedTokens.filter((t) => actualLower.includes(t)).length;
      const overlap = hits / expectedTokens.length;
      score = Math.max(score, 0.35 + overlap * 0.6);
      if (overlap < 0.2) score = Math.min(score, 0.4);
    }
  }
  return Math.min(1, Math.max(0, score));
}

function stepsPrompt(options: GEvalOptions, actual: string): string {
  return [
    "You generate G-Eval evaluation steps.",
    "Reply JSON only: {\"steps\": string[]}",
    "Write 3 to 6 concrete steps a judge should follow.",
    "",
    `CRITERIA:\n${options.criteria}`,
    options.input ? `\nINPUT:\n${options.input}` : "",
    options.expected ? `\nEXPECTED:\n${options.expected}` : "",
    `\nACTUAL:\n${actual}`,
  ]
    .filter((line) => line !== "")
    .join("\n");
}

function scorePrompt(
  options: GEvalOptions,
  actual: string,
  steps: string[],
): string {
  return [
    "You are a G-Eval judge. Follow the evaluation steps, then score the actual output.",
    "Reply JSON only: {\"score\": number, \"rationale\": string}",
    "score is from 0 to 1 (1 is best). You may also return an integer 1-5; it will be normalized.",
    "",
    `METRIC: ${options.name}`,
    `CRITERIA:\n${options.criteria}`,
    "",
    "EVALUATION STEPS:",
    ...steps.map((s, i) => `${i + 1}. ${s}`),
    options.input ? `\nINPUT:\n${options.input}` : "",
    options.expected ? `\nEXPECTED:\n${options.expected}` : "",
    `\nACTUAL:\n${actual}`,
  ]
    .filter((line) => line !== "")
    .join("\n");
}

function normalizeScore(raw: number): number {
  if (raw > 1 && raw <= 5) return (raw - 1) / 4;
  if (raw > 5) return Math.min(1, raw / 10);
  return Math.min(1, Math.max(0, raw));
}

function parseSteps(content: string): string[] | null {
  try {
    const match = content.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(match?.[0] ?? "{}") as { steps?: unknown };
    if (!Array.isArray(parsed.steps)) return null;
    const steps = parsed.steps
      .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
      .map((s) => s.trim());
    return steps.length > 0 ? steps : null;
  } catch {
    return null;
  }
}

/**
 * G-Eval: optional step generation, then a scored evaluation.
 * Mock provider stays offline and deterministic. Live providers fail closed
 * by default (`judge.failOnFallback` is not false).
 */
export async function gEval(
  actual: string,
  options: GEvalOptions,
  cfg: JudgeConfig = {},
): Promise<GEvalResult> {
  const cacheParts = {
    kind: "g-eval",
    provider: resolveProvider(cfg) ?? "mock",
    model: cfg.model ?? "",
    actual,
    options,
  };
  const cached = readCache<GEvalResult>("judge", cacheParts);
  if (cached) return { ...cached, costUsd: 0 };
  const result = await gEvalUncached(actual, options, cfg);
  writeCache("judge", cacheParts, result);
  return result;
}

async function gEvalUncached(
  actual: string,
  options: GEvalOptions,
  cfg: JudgeConfig,
): Promise<GEvalResult> {
  const threshold = options.threshold ?? 0.5;
  const provider = resolveProvider(cfg) ?? "mock";
  if (provider === "mock") {
    const steps = options.evaluationSteps?.length
      ? options.evaluationSteps
      : DEFAULT_STEPS;
    const score = mockGEvalScore(actual, { ...options, evaluationSteps: steps });
    return {
      name: options.name,
      passed: score >= threshold,
      score,
      rationale: `mock G-Eval (${options.name}): ${steps.length} steps`,
      costUsd: 0,
      steps,
    };
  }

  let costUsd = 0;
  let steps = options.evaluationSteps?.filter((s) => s.trim().length > 0) ?? [];
  if (steps.length === 0) {
    const generated = await completeJudge(stepsPrompt(options, actual), cfg);
    costUsd += generated.costUsd;
    if (!generated.ok) {
      if (failClosed(cfg, provider)) {
        return {
          name: options.name,
          passed: false,
          score: 0,
          rationale: `judge failed closed: ${generated.error ?? "step generation failed"}`,
          costUsd,
          steps: [],
          fallbackFailed: true,
        };
      }
      steps = DEFAULT_STEPS;
    } else {
      steps = parseSteps(generated.content) ?? DEFAULT_STEPS;
    }
  }

  const scored = await completeJudge(scorePrompt(options, actual, steps), cfg);
  costUsd += scored.costUsd;
  if (!scored.ok) {
    if (failClosed(cfg, provider)) {
      return {
        name: options.name,
        passed: false,
        score: 0,
        rationale: `judge failed closed: ${scored.error ?? "scoring failed"}`,
        costUsd,
        steps,
        fallbackFailed: true,
      };
    }
    const score = mockGEvalScore(actual, { ...options, evaluationSteps: steps });
    return {
      name: options.name,
      passed: score >= threshold,
      score,
      rationale: `mock fallback (${scored.error ?? "scoring failed"})`,
      costUsd,
      steps,
    };
  }

  const parsed = parseJudgeJson(scored.content) as {
    score?: number;
    rationale?: string;
  };
  if (typeof parsed.score !== "number") {
    if (failClosed(cfg, provider)) {
      return {
        name: options.name,
        passed: false,
        score: 0,
        rationale: "judge failed closed: G-Eval returned no score",
        costUsd,
        steps,
        fallbackFailed: true,
      };
    }
    const score = mockGEvalScore(actual, {
      ...options,
      evaluationSteps: steps,
    });
    return {
      name: options.name,
      passed: score >= threshold,
      score,
      rationale: "mock fallback (no score)",
      costUsd,
      steps,
    };
  }

  const score = normalizeScore(parsed.score);
  return {
    name: options.name,
    passed: score >= threshold,
    score,
    rationale: parsed.rationale ?? `G-Eval ${options.name}`,
    costUsd,
    steps,
  };
}
