import type { JudgeConfig } from "../types/config.js";
import { mockJudgePass, mockJudgeScore } from "./mock.js";
import {
  completeJudge,
  failClosed,
  parseJudgeJson,
  resolveProvider,
} from "./complete.js";
import { readCache, writeCache } from "../engine/cache.js";

export { mockJudgePass, mockJudgeScore } from "./mock.js";
export { embed, similarity, cosineSimilarity, mockEmbed, EmbeddingError } from "./embeddings.js";
export {
  gEval,
  mockGEvalScore,
  type GEvalOptions,
  type GEvalResult,
} from "./g-eval.js";
export {
  completeJudge,
  failClosed,
  parseJudgeJson,
  resolveProvider,
} from "./complete.js";

export interface JudgeResult {
  passed: boolean;
  score: number;
  rationale: string;
  costUsd: number;
  votes?: boolean[];
  /** Present when a live judge call failed and the assertion failed closed. */
  fallbackFailed?: boolean;
}

/** Extra fields the judge sees besides the criterion and the actual output. */
export interface JudgeFields {
  input?: string;
  expected?: string;
}

function failedClosed(reason: string): {
  passed: boolean;
  score: number;
  rationale: string;
  costUsd: number;
  fallbackFailed: boolean;
} {
  return {
    passed: false,
    score: 0,
    rationale: `judge failed closed: ${reason}`,
    costUsd: 0,
    fallbackFailed: true,
  };
}

function mockFallback(
  response: string,
  criterion: string,
  reason: string,
): { passed: boolean; score: number; rationale: string; costUsd: number } {
  const score = mockJudgeScore(response, criterion);
  return {
    passed: score >= 0.5,
    score,
    rationale: `mock fallback (${reason})`,
    costUsd: 0,
  };
}

/** Build the criterion-judge prompt, including input and expected when set. */
export function buildJudgePrompt(
  response: string,
  criterion: string,
  fields?: JudgeFields,
): string {
  const parts = [
    "You are a strict LLM output judge. Score 0-1 whether the RESPONSE satisfies the CRITERION. Reply JSON: {\"score\":number,\"passed\":boolean,\"rationale\":string}",
    "",
    `CRITERION:\n${criterion}`,
  ];
  if (fields?.input) parts.push("", `INPUT:\n${fields.input}`);
  if (fields?.expected) parts.push("", `EXPECTED:\n${fields.expected}`);
  parts.push("", `RESPONSE:\n${response}`);
  return parts.join("\n");
}

function mockCriterion(criterion: string, fields?: JudgeFields): string {
  // Input is context for a live judge. The mock scorer looks for criterion
  // tokens in the response, so the question text must not dilute that overlap.
  if (fields?.expected) return `${criterion}\nEXPECTED: ${fields.expected}`;
  return criterion;
}

async function callLiveJudge(
  response: string,
  criterion: string,
  cfg: JudgeConfig,
  fields: JudgeFields | undefined,
  provider: string,
): Promise<{
  passed: boolean;
  score: number;
  rationale: string;
  costUsd: number;
  fallbackFailed?: boolean;
}> {
  const prompt = buildJudgePrompt(response, criterion, fields);
  const completion = await completeJudge(prompt, cfg);
  if (!completion.ok) {
    const reason = completion.error ?? "judge call failed";
    if (failClosed(cfg, provider)) return failedClosed(reason);
    return mockFallback(response, mockCriterion(criterion, fields), reason);
  }
  const parsed = parseJudgeJson(completion.content);
  const mockKey = mockCriterion(criterion, fields);
  if (
    typeof parsed.score !== "number" &&
    parsed.passed === undefined &&
    failClosed(cfg, provider)
  ) {
    return failedClosed("judge returned no score");
  }
  const score =
    typeof parsed.score === "number"
      ? parsed.score
      : mockJudgeScore(response, mockKey);
  return {
    passed: parsed.passed ?? score >= 0.5,
    score,
    rationale: parsed.rationale ?? "",
    costUsd: completion.costUsd,
  };
}

async function singleJudge(
  response: string,
  criterion: string,
  cfg: JudgeConfig,
  fields?: JudgeFields,
): Promise<{
  passed: boolean;
  score: number;
  rationale: string;
  costUsd: number;
  fallbackFailed?: boolean;
}> {
  const provider = resolveProvider(cfg) ?? "mock";
  if (provider !== "mock") {
    return callLiveJudge(response, criterion, cfg, fields, provider);
  }
  const mockKey = mockCriterion(criterion, fields);
  const score = mockJudgeScore(response, mockKey);
  return {
    passed: mockJudgePass(response, mockKey),
    score,
    rationale: "deterministic mock judge",
    costUsd: 0,
  };
}

/** Judge with optional majority votes. Pass `fields` so the judge sees input and expected. */
export async function judge(
  response: string,
  criterion: string,
  cfg: JudgeConfig = {},
  fields?: JudgeFields,
): Promise<JudgeResult> {
  const cacheParts = {
    provider: resolveProvider(cfg) ?? "mock",
    model: cfg.model ?? "",
    response,
    criterion,
    fields: fields ?? null,
    votes: cfg.votes ?? 1,
  };
  const cached = readCache<JudgeResult>("judge", cacheParts);
  if (cached) return { ...cached, costUsd: 0 };
  const result = await judgeUncached(response, criterion, cfg, fields);
  writeCache("judge", cacheParts, result);
  return result;
}

async function judgeUncached(
  response: string,
  criterion: string,
  cfg: JudgeConfig,
  fields?: JudgeFields,
): Promise<JudgeResult> {
  const votes = Math.max(1, cfg.votes ?? 1);
  const results: Array<{
    passed: boolean;
    score: number;
    rationale: string;
    costUsd: number;
    fallbackFailed?: boolean;
  }> = [];
  for (let i = 0; i < votes; i++) {
    results.push(await singleJudge(response, criterion, cfg, fields));
  }
  const passVotes = results.map((r) => r.passed);
  const passedCount = passVotes.filter(Boolean).length;
  const passed = passedCount > votes / 2;
  const score = results.reduce((s, r) => s + r.score, 0) / results.length;
  const costUsd = results.reduce((s, r) => s + r.costUsd, 0);
  const fallbackFailed = results.some((r) => r.fallbackFailed);
  return {
    passed,
    score,
    rationale: results.map((r) => r.rationale).filter(Boolean).join("; ") || "ok",
    costUsd,
    votes: votes > 1 ? passVotes : undefined,
    fallbackFailed: fallbackFailed || undefined,
  };
}
