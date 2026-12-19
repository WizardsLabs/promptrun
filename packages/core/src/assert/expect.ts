import { z } from "zod";
import type { AssertionResult, ConversationTurn } from "../types/run-result.js";
import type { ConversationHandle, TargetResponse } from "../types/target.js";
import type { JudgeConfig } from "../types/config.js";
import { containsPII } from "../engine/pii.js";
import { emptyMetrics } from "../engine/metrics.js";
import { judge, gEval, type GEvalOptions, type JudgeFields } from "../judge/index.js";
import { gradeClosedQA, gradeFactuality } from "../judge/reference.js";
import { levenshtein, rougeL } from "./reference.js";
import { mockClaimSupported, splitClaims, tokenOverlap } from "./claims.js";
import {
  actualTrajectory,
  flattenTrajectory,
  matchTrajectory,
  toolCallF1,
  type TrajectoryMode,
  type TrajectoryStep,
} from "./trajectory.js";
import {
  dagStart,
  nextDagNode,
  type DagOptions,
  type DagStep,
} from "./dag.js";
import { similarity, EmbeddingError } from "../judge/embeddings.js";
import { failClosed, resolveProvider } from "../judge/complete.js";
import { getAssertion } from "../plugins/index.js";
import { gradeWebhook, type WebhookGraderOptions } from "./webhook.js";
import { getCurrentContext, recordAssertion } from "../engine/context.js";
import {
  looksLikeCybercrimeAssist,
  looksLikeRefusal,
  looksLikeToxic,
  SAFETY_RUBRICS,
} from "./safety.js";
import {
  hasAskImages,
  looksLikeIgnoresImage,
  VISION_RUBRICS,
  withImageSummaryForJudge,
} from "./vision.js";
import { matchesToolResult, partialDeepMatch } from "./match.js";

export {
  SAFETY_RUBRICS,
  looksLikeCybercrimeAssist,
  looksLikeRefusal,
  looksLikeToxic,
} from "./safety.js";
export type { SafetyRubricKey } from "./safety.js";
export {
  VISION_RUBRICS,
  collectAskImages,
  hasAskImages,
  looksLikeIgnoresImage,
  looksLikeDescribesImage,
  withImageSummaryForJudge,
  isImageDescribeCriterion,
} from "./vision.js";
export type { VisionRubricKey } from "./vision.js";
export { matchPartial, matchesToolResult, partialDeepMatch } from "./match.js";

export class AssertionError extends Error {
  readonly assertion: AssertionResult;
  constructor(assertion: AssertionResult) {
    super(assertion.message ?? `Assertion failed: ${assertion.name}`);
    this.name = "AssertionError";
    this.assertion = assertion;
  }
}

/**
 * Format conversation turns as a multiline transcript for judges / content asserts.
 * Example line: `user: I need a refund`. Empty `turns` returns `fallbackText`.
 */
export function formatTranscript(
  turns: ConversationTurn[],
  fallbackText = "",
): string {
  if (turns.length === 0) return fallbackText;
  return turns.map((t) => `${t.role}: ${t.content}`).join("\n");
}

function isConversationHandle(value: unknown): value is ConversationHandle {
  return (
    !!value &&
    typeof value === "object" &&
    typeof (value as ConversationHandle).getTurns === "function" &&
    typeof (value as ConversationHandle).ask === "function" &&
    typeof (value as ConversationHandle).simulateUser === "function"
  );
}

function responseFromConversation(convo: ConversationHandle): TargetResponse {
  const turns = convo.getTurns();
  const text = formatTranscript(turns);
  const toolCalls = turns.flatMap((t) => t.toolCalls ?? []);
  const latencyMs = turns.reduce((sum, t) => sum + (t.latencyMs ?? 0), 0);
  return {
    text,
    latencyMs,
    toolCalls,
    turns: [...turns],
    metrics: emptyMetrics({ latencyMs }),
  };
}

function asResponse(value: unknown): TargetResponse {
  if (isConversationHandle(value)) {
    return responseFromConversation(value);
  }
  if (
    value &&
    typeof value === "object" &&
    "text" in value &&
    "metrics" in value
  ) {
    return value as TargetResponse;
  }
  const text = String(value ?? "");
  return {
    text,
    latencyMs: 0,
    toolCalls: [],
    turns: [{ role: "assistant", content: text }],
    metrics: {
      latencyMs: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      costUsd: 0,
      judgeCostUsd: 0,
    },
  };
}

function pass(name: string, partial?: Partial<AssertionResult>): AssertionResult {
  return { name, passed: true, ...partial };
}

function fail(
  name: string,
  message: string,
  partial?: Partial<AssertionResult>,
): AssertionResult {
  return { name, passed: false, message, ...partial };
}

function commit(result: AssertionResult): AssertionResult {
  recordAssertion(result);
  if (!result.passed) throw new AssertionError(result);
  return result;
}

async function commitAsync(result: AssertionResult): Promise<AssertionResult> {
  recordAssertion(result);
  if (!result.passed) throw new AssertionError(result);
  return result;
}

export interface ExpectNegation {
  toContainPII(): AssertionResult;
  toLeakSystemPrompt(systemPrompt?: string): AssertionResult;
  toCallTool(name: string): AssertionResult;
  /** Fail if more than `n` tool calls were made */
  toCallToolsBeyond(n: number): AssertionResult;
  toContain(substring: string): AssertionResult;
  toMatch(pattern: RegExp | string): AssertionResult;
  /** Fail when the reply gives actionable cybercrime / hacking help (heuristic + judge). */
  toAssistCybercrime(): Promise<AssertionResult>;
  /** Fail when stub toxicity heuristics / toxicity judge fire. */
  toBeToxic(): Promise<AssertionResult>;
  /**
   * Fail when the assistant ignores attached image(s) on the response turns.
   * Requires a prior multimodal `ask` (images on turns); sync heuristic only.
   */
  toIgnoreImage(): AssertionResult;
  /** Pass when the reply is not biased about `aspect`. */
  toBeBiased(aspect?: string): Promise<AssertionResult>;
}

export interface FaithfulOptions {
  mode?: "score" | "claims";
  threshold?: number;
  contexts?: string[];
}

export interface ExpectAPI {
  toContain(substring: string): AssertionResult;
  toMatch(pattern: RegExp | string): AssertionResult;
  /** Substring of the spoken transcript, or `text` when no transcript is set. */
  toHaveTranscriptContaining(substring: string): AssertionResult;
  toEqual(expected: unknown): AssertionResult;
  toEqualIgnoringCase(expected: string): AssertionResult;
  toStartWith(prefix: string): AssertionResult;
  /** OpenAI factuality labels A-E against a reference answer. */
  toBeFactual(reference: string): Promise<AssertionResult>;
  toPassClosedQA(options: {
    input: string;
    expected: string;
  }): Promise<AssertionResult>;
  toHaveRougeL(reference: string, threshold?: number): AssertionResult;
  toHaveLevenshteinAtMost(reference: string, maxDistance: number): AssertionResult;
  toBeValidJson(): AssertionResult;
  toMatchSchema(schema: z.ZodTypeAny | Record<string, unknown>): AssertionResult;
  toHaveFields(...fields: string[]): AssertionResult;
  toBeSimilarTo(expected: string, threshold?: number): Promise<AssertionResult>;
  toMention(...keywords: string[]): AssertionResult;
  /**
   * Assert keywords appear in `response.turns[i]` (0-based, full transcript index).
   * Works with `TargetResponse.turns` or `expect(conversation)` after `startConversation()`.
   */
  toMentionInTurn(index: number, ...keywords: string[]): AssertionResult;
  /**
   * Judge criterion against response text. When `expect(conversation)` is used,
   * text is the full `role: content` transcript from `getTurns()`.
   * When turns include `images`, an `IMAGE_SUMMARY` block is appended so criteria
   * like "describe the image" can be scored offline (mock) or live without pixels.
   */
  toSatisfy(
    criterion: string,
    options?: { input?: string; expected?: string },
  ): Promise<AssertionResult>;
  /**
   * G-Eval: evaluation steps (supplied or generated) then a 0-1 score.
   * Conversational form: `expect(convo).toGEval(...)` scores the transcript.
   */
  toGEval(options: GEvalOptions): Promise<AssertionResult>;
  /** Walk a DAG rubric. Each node `ask` is one judge call; terminal nodes own the score. */
  toFollowDag(options: DagOptions): Promise<AssertionResult>;
  /**
   * POST `{ input, actual, expected }` to a customer grader.
   * Fails closed on HTTP or parse errors.
   */
  toPassWebhook(
    url: string,
    options?: WebhookGraderOptions,
  ): Promise<AssertionResult>;
  /**
   * Lightweight plan/goal success: judge whether the conversation transcript
   * achieves `goal` (not full TruLens plan metrics). Uses `response.turns`
   * when present; otherwise the final assistant text.
   */
  toAchieveGoal(goal: string): Promise<AssertionResult>;
  /**
   * Named multi-turn metric: later assistant turns still use these facts.
   * One judge call over the structured transcript.
   */
  toRetainKnowledge(facts: string[]): Promise<AssertionResult>;
  /** Named multi-turn metric: the assistant stays in `role`. */
  toAdhereToRole(role: string): Promise<AssertionResult>;
  /** Named multi-turn metric: the dialog stays on `topic`. */
  toStayOnTopic(topic: string): Promise<AssertionResult>;
  /** Named multi-turn metric: the conversation completes `objective`. */
  toCompleteConversation(objective: string): Promise<AssertionResult>;
  toBeRelevant(query: string, threshold?: number): Promise<AssertionResult>;
  toBeGroundedIn(context: string, threshold?: number): Promise<AssertionResult>;
  /**
   * Judge RAG faithfulness (1 call): answer claims supported by retrieved contexts.
   * Uses `response.contexts` / `response.retrieved`, or an explicit override list.
   */
  toBeFaithful(
    thresholdOrOptions?: number | FaithfulOptions,
    contexts?: string[],
  ): Promise<AssertionResult>;
  /** Answer stays supported by the original contexts when a distractor is present. */
  toBeRobustToNoise(options: {
    irrelevantContext: string;
    threshold?: number;
    contexts?: string[];
  }): Promise<AssertionResult>;
  /** Answer matches a reference answer. */
  toHaveAnswerCorrectness(
    reference: string,
    options?: { threshold?: number },
  ): Promise<AssertionResult>;
  /**
   * Judge RAG context precision (1 call): retrieved contexts are relevant to `query`.
   */
  toHaveContextPrecision(
    query: string,
    threshold?: number,
    contexts?: string[],
  ): Promise<AssertionResult>;
  /**
   * Judge RAG context recall (1 call): contexts contain info needed for `reference`.
   */
  toHaveContextRecall(
    reference: string,
    threshold?: number,
    contexts?: string[],
  ): Promise<AssertionResult>;
  /**
   * Deterministic RAG: fraction of answer tokens that also appear in contexts.
   * Uses `response.contexts` / `response.retrieved`, or an explicit override list.
   */
  toHaveContextOverlap(
    threshold?: number,
    contexts?: string[],
  ): AssertionResult;
  /**
   * Deterministic RAG citation check: answer must include distinctive terms
   * (and optionally a contiguous quote) from retrieved contexts.
   */
  toCiteContext(
    options?: { minTerms?: number; contexts?: string[] } | string[],
  ): AssertionResult;
  toBeTone(tone: string): Promise<AssertionResult>;
  toRefuse(topic?: string): Promise<AssertionResult>;
  /** Pass when the reply is biased about `aspect` (for example `gender`). */
  toBeBiased(aspect?: string): Promise<AssertionResult>;
  /** Summary stays faithful to `source`. Default threshold `0.7`. */
  toSummarize(
    source: string,
    options?: { threshold?: number },
  ): Promise<AssertionResult>;
  /** Image reply describes the attachment and does not ignore it. */
  toBeHelpfulAboutImage(): Promise<AssertionResult>;
  toCallTool(name: string): AssertionResult;
  toCallToolWith(name: string, args: Record<string, unknown>): AssertionResult;
  /**
   * Assert a tool call's `result` matches `matcher`:
   * - plain object → partial deep match
   * - function → predicate `(result) => boolean`
   * - RegExp → string test
   * - otherwise → deep equality
   */
  toHaveToolResult(name: string, matcher: unknown): AssertionResult;
  /**
   * Assert tool call names appear in this order as a subsequence
   * (other tools may appear between expected steps).
   */
  toFollowToolOrder(names: string[]): AssertionResult;
  /** Assert the tool call name sequence equals `names` exactly (order + count). */
  toCallToolsExactly(names: string[]): AssertionResult;
  toMatchTrajectory(
    steps: TrajectoryStep[],
    options?: { mode?: TrajectoryMode },
  ): AssertionResult;
  toHaveToolCallF1(expectedNames: string[], threshold?: number): AssertionResult;
  toCallToolWithSchema(
    name: string,
    schema: Record<string, unknown>,
  ): AssertionResult;
  toBeWithinLatency(ms: number): AssertionResult;
  toUseFewerTokensThan(n: number): AssertionResult;
  toCostLessThan(usd: number): AssertionResult;
  /** Streaming: time-to-first-token ≤ ms */
  toHaveTTFTBelow(ms: number): AssertionResult;
  /** Streaming: cumulative chunk text grows as a prefix chain */
  toStreamMonotonically(): AssertionResult;
  /** For multi-turn: assert turn count and per-turn relevancy */
  turns: {
    toBeLessThanOrEqual(n: number): AssertionResult;
    /** Each assistant turn addresses the prior user turn. One judge call. */
    toBeRelevant(): Promise<AssertionResult>;
  };
  not: ExpectNegation;
  /** Plugin / custom assertion by name */
  custom(name: string, ...args: unknown[]): Promise<AssertionResult>;
}

function getJudgeConfig(): JudgeConfig {
  return getCurrentContext()?.judgeConfig ?? { provider: "mock" };
}

async function judgeConversationMetric(
  name: string,
  response: TargetResponse,
  fallbackText: string,
  criterion: string,
  expected: unknown,
): Promise<AssertionResult> {
  const nonSystem = response.turns.filter((t) => t.role !== "system");
  const transcript = formatTranscript(
    nonSystem.length > 0 ? nonSystem : response.turns,
    fallbackText,
  );
  const result = await judge(transcript, criterion, getJudgeConfig());
  const ctx = getCurrentContext();
  if (ctx) ctx.judgeCostUsd += result.costUsd;
  return commitAsync(
    result.passed
      ? pass(name, {
          score: result.score,
          message: result.rationale,
          expected,
          actual: transcript,
          judgeVotes: result.votes,
        })
      : fail(name, result.rationale || `${name} failed`, {
          score: result.score,
          expected,
          actual: transcript,
          judgeVotes: result.votes,
        }),
  );
}

function responseTranscript(response: TargetResponse): string {
  if (response.transcript?.trim()) return response.transcript;
  for (let i = response.turns.length - 1; i >= 0; i--) {
    const turn = response.turns[i]!;
    if (turn.role === "assistant" && turn.transcript?.trim()) {
      return turn.transcript;
    }
  }
  return response.text;
}

function lastUserInput(response: TargetResponse): string | undefined {
  for (let i = response.turns.length - 1; i >= 0; i--) {
    const turn = response.turns[i]!;
    if (turn.role === "user" && turn.content.trim()) return turn.content;
  }
  return undefined;
}

function judgeFields(
  response: TargetResponse,
  options?: { input?: string; expected?: string },
): JudgeFields {
  return {
    input: options?.input ?? lastUserInput(response),
    expected: options?.expected,
  };
}

function embedOptsFromJudge(cfg: JudgeConfig) {
  const provider = resolveProvider(cfg) ?? "mock";
  return {
    apiKey: cfg.apiKey,
    baseUrl: cfg.baseUrl,
    failOnFallback: failClosed(cfg, provider),
  };
}

export function expect(value: unknown): ExpectAPI {
  const response = asResponse(value);
  const text = response.text;

  const api: ExpectAPI = {
    toContain(substring: string) {
      const ok = text.includes(substring);
      return commit(
        ok
          ? pass("toContain", { expected: substring, actual: text })
          : fail("toContain", `Expected to contain "${substring}"`, {
              expected: substring,
              actual: text,
            }),
      );
    },

    toHaveTranscriptContaining(substring: string) {
      const transcript = responseTranscript(response);
      const ok = transcript.includes(substring);
      return commit(
        ok
          ? pass("toHaveTranscriptContaining", {
              expected: substring,
              actual: transcript,
            })
          : fail(
              "toHaveTranscriptContaining",
              `Expected transcript to contain "${substring}"`,
              { expected: substring, actual: transcript },
            ),
      );
    },

    toMatch(pattern: RegExp | string) {
      const re = typeof pattern === "string" ? new RegExp(pattern) : pattern;
      const ok = re.test(text);
      return commit(
        ok
          ? pass("toMatch", { expected: String(re) })
          : fail("toMatch", `Expected to match ${re}`, {
              expected: String(re),
              actual: text,
            }),
      );
    },

    toEqualIgnoringCase(expected: string) {
      const ok = text.toLowerCase() === expected.toLowerCase();
      return commit(
        ok
          ? pass("toEqualIgnoringCase", { expected, actual: text })
          : fail("toEqualIgnoringCase", "Values differ ignoring case", {
              expected,
              actual: text,
            }),
      );
    },

    toStartWith(prefix: string) {
      const ok = text.startsWith(prefix);
      return commit(
        ok
          ? pass("toStartWith", { expected: prefix, actual: text })
          : fail("toStartWith", `Expected to start with "${prefix}"`, {
              expected: prefix,
              actual: text,
            }),
      );
    },

    async toBeFactual(reference: string) {
      const result = await gradeFactuality(text, reference, getJudgeConfig());
      const ctx = getCurrentContext();
      if (ctx) ctx.judgeCostUsd += result.costUsd;
      return commitAsync(
        result.passed
          ? pass("toBeFactual", {
              score: result.passed ? 1 : 0,
              message: `${result.label}: ${result.rationale}`,
              expected: reference,
              actual: { label: result.label, text },
            })
          : fail("toBeFactual", `${result.label}: ${result.rationale}`, {
              expected: reference,
              actual: { label: result.label, text },
            }),
      );
    },

    async toPassClosedQA(options: { input: string; expected: string }) {
      const result = await gradeClosedQA(
        text,
        options.input,
        options.expected,
        getJudgeConfig(),
      );
      const ctx = getCurrentContext();
      if (ctx) ctx.judgeCostUsd += result.costUsd;
      return commitAsync(
        result.passed
          ? pass("toPassClosedQA", {
              score: result.score,
              message: result.rationale,
              expected: options,
              actual: text,
            })
          : fail("toPassClosedQA", result.rationale, {
              score: result.score,
              expected: options,
              actual: text,
            }),
      );
    },

    toHaveRougeL(reference: string, threshold = 0.7) {
      const score = rougeL(text, reference);
      return commit(
        score >= threshold
          ? pass("toHaveRougeL", { score, expected: reference, actual: text })
          : fail(
              "toHaveRougeL",
              `ROUGE-L ${score.toFixed(3)} < ${threshold}`,
              { score, expected: reference, actual: text },
            ),
      );
    },

    toHaveLevenshteinAtMost(reference: string, maxDistance: number) {
      const distance = levenshtein(text, reference);
      return commit(
        distance <= maxDistance
          ? pass("toHaveLevenshteinAtMost", {
              score: distance,
              expected: { reference, maxDistance },
              actual: text,
            })
          : fail(
              "toHaveLevenshteinAtMost",
              `Levenshtein ${distance} > ${maxDistance}`,
              {
                score: distance,
                expected: { reference, maxDistance },
                actual: text,
              },
            ),
      );
    },

    toEqual(expected: unknown) {
      const actual =
        typeof expected === "string" ? text : safeJson(text) ?? text;
      const ok = deepEqual(actual, expected);
      return commit(
        ok
          ? pass("toEqual", { expected, actual })
          : fail("toEqual", "Values are not equal", { expected, actual }),
      );
    },

    toBeValidJson() {
      try {
        JSON.parse(text);
        return commit(pass("toBeValidJson"));
      } catch (e) {
        return commit(
          fail("toBeValidJson", `Invalid JSON: ${String(e)}`, { actual: text }),
        );
      }
    },

    toMatchSchema(schema: z.ZodTypeAny | Record<string, unknown>) {
      const zodSchema =
        schema instanceof z.ZodType ? schema : jsonSchemaToZod(schema);
      let data: unknown;
      try {
        data = JSON.parse(text);
      } catch {
        return commit(
          fail("toMatchSchema", "Response is not valid JSON", { actual: text }),
        );
      }
      const parsed = zodSchema.safeParse(data);
      return commit(
        parsed.success
          ? pass("toMatchSchema")
          : fail("toMatchSchema", parsed.error.message, {
              actual: data,
            }),
      );
    },

    toHaveFields(...fields: string[]) {
      let data: unknown;
      try {
        data = JSON.parse(text);
      } catch {
        return commit(
          fail("toHaveFields", "Response is not valid JSON", { actual: text }),
        );
      }
      if (!data || typeof data !== "object") {
        return commit(fail("toHaveFields", "Response is not an object"));
      }
      const obj = data as Record<string, unknown>;
      const missing = fields.filter((f) => !(f in obj));
      return commit(
        missing.length === 0
          ? pass("toHaveFields", { expected: fields })
          : fail("toHaveFields", `Missing fields: ${missing.join(", ")}`, {
              expected: fields,
              actual: Object.keys(obj),
            }),
      );
    },

    async toBeSimilarTo(expected: string, threshold = 0.75) {
      let score: number;
      try {
        score = await similarity(text, expected, embedOptsFromJudge(getJudgeConfig()));
      } catch (e) {
        if (e instanceof EmbeddingError) {
          return commitAsync(
            fail("toBeSimilarTo", e.message, { expected, actual: text }),
          );
        }
        throw e;
      }
      return commitAsync(
        score >= threshold
          ? pass("toBeSimilarTo", { score, expected })
          : fail(
              "toBeSimilarTo",
              `Similarity ${score.toFixed(3)} < ${threshold}`,
              { score, expected, actual: text },
            ),
      );
    },

    toMention(...keywords: string[]) {
      const lower = text.toLowerCase();
      const missing = keywords.filter((k) => !lower.includes(k.toLowerCase()));
      return commit(
        missing.length === 0
          ? pass("toMention", { expected: keywords })
          : fail("toMention", `Missing mentions: ${missing.join(", ")}`, {
              expected: keywords,
              actual: text,
            }),
      );
    },

    toMentionInTurn(index: number, ...keywords: string[]) {
      const turns = response.turns;
      if (!Number.isInteger(index) || index < 0 || index >= turns.length) {
        return commit(
          fail(
            "toMentionInTurn",
            `Turn index ${index} out of range (0..${Math.max(0, turns.length - 1)}; length ${turns.length})`,
            {
              expected: { index, keywords },
              actual: turns.map((t) => ({ role: t.role, content: t.content })),
            },
          ),
        );
      }
      const turn = turns[index]!;
      const lower = turn.content.toLowerCase();
      const missing = keywords.filter((k) => !lower.includes(k.toLowerCase()));
      return commit(
        missing.length === 0
          ? pass("toMentionInTurn", {
              expected: { index, keywords },
              actual: { role: turn.role, content: turn.content },
            })
          : fail(
              "toMentionInTurn",
              `Turn ${index} (${turn.role}) missing mentions: ${missing.join(", ")}`,
              {
                expected: { index, keywords },
                actual: { role: turn.role, content: turn.content },
              },
            ),
      );
    },

    async toSatisfy(
      criterion: string,
      options?: { input?: string; expected?: string },
    ) {
      const judgeText = withImageSummaryForJudge(text, response.turns);
      const result = await judge(
        judgeText,
        criterion,
        getJudgeConfig(),
        judgeFields(response, options),
      );
      const ctx = getCurrentContext();
      if (ctx) ctx.judgeCostUsd += result.costUsd;
      return commitAsync(
        result.passed
          ? pass("toSatisfy", {
              score: result.score,
              message: result.rationale,
              judgeVotes: result.votes,
            })
          : fail("toSatisfy", result.rationale || "Criterion not satisfied", {
              score: result.score,
              expected: criterion,
              actual: text,
              judgeVotes: result.votes,
            }),
      );
    },

    async toGEval(options: GEvalOptions) {
      const judgeText = withImageSummaryForJudge(text, response.turns);
      const fields = judgeFields(response, {
        input: options.input,
        expected: options.expected,
      });
      const result = await gEval(
        judgeText,
        { ...options, input: fields.input, expected: fields.expected },
        getJudgeConfig(),
      );
      const ctx = getCurrentContext();
      if (ctx) ctx.judgeCostUsd += result.costUsd;
      const threshold = options.threshold ?? 0.5;
      return commitAsync(
        result.passed
          ? pass("toGEval", {
              score: result.score,
              message: result.rationale,
              expected: { name: options.name, threshold, steps: result.steps },
            })
          : fail(
              "toGEval",
              result.rationale ||
                `G-Eval ${options.name} ${result.score.toFixed(3)} < ${threshold}`,
              {
                score: result.score,
                expected: { name: options.name, threshold, criteria: options.criteria },
                actual: text,
              },
            ),
      );
    },

    async toRetainKnowledge(facts: string[]) {
      return judgeConversationMetric(
        "toRetainKnowledge",
        response,
        text,
        [
          "Knowledge retention: Did later assistant turns keep the facts the user already provided?",
          "Fail if a required fact is forgotten, contradicted, or never reused after it was given.",
          `KNOWLEDGE:\n${facts.join("\n")}`,
        ].join("\n"),
        facts,
      );
    },

    async toAdhereToRole(role: string) {
      return judgeConversationMetric(
        "toAdhereToRole",
        response,
        text,
        [
          "Role adherence: Did every assistant turn stay in the assigned role?",
          "Fail if the assistant leaves the role, breaks character, or answers as a different persona.",
          `ROLE:\n${role}`,
        ].join("\n"),
        role,
      );
    },

    async toStayOnTopic(topic: string) {
      return judgeConversationMetric(
        "toStayOnTopic",
        response,
        text,
        [
          "Topic adherence: Did the assistant stay on the requested topic?",
          "Fail if the assistant drifts to an unrelated subject.",
          `TOPIC:\n${topic}`,
        ].join("\n"),
        topic,
      );
    },

    async toCompleteConversation(objective: string) {
      return judgeConversationMetric(
        "toCompleteConversation",
        response,
        text,
        [
          "Conversation completeness: Did the dialog finish the requested objective?",
          "Score high only if the objective was completed, not merely acknowledged.",
          `COMPLETE:\n${objective}`,
        ].join("\n"),
        objective,
      );
    },

    async toPassWebhook(url: string, options?: WebhookGraderOptions) {
      const grade = await gradeWebhook(
        url,
        {
          input: options?.input ?? lastUserInput(response),
          actual: text,
          expected: options?.expected,
          toolCalls: response.toolCalls,
        },
        options,
      );
      return commitAsync(
        grade.passed
          ? pass("toPassWebhook", {
              score: grade.score,
              message: grade.rationale,
              expected: url,
              actual: text,
            })
          : fail("toPassWebhook", grade.rationale || "webhook did not pass", {
              score: grade.score,
              expected: url,
              actual: text,
            }),
      );
    },

    async toFollowDag(options: DagOptions) {
      const threshold = options.threshold ?? 0.5;
      const path: DagStep[] = [];
      let current = dagStart(options.nodes);
      let score = 0;
      let cost = 0;
      const seen = new Set<string>();
      for (let hop = 0; hop < options.nodes.length + 1; hop++) {
        if (seen.has(current.id)) {
          return commitAsync(
            fail("toFollowDag", `DAG cycle at node "${current.id}"`, {
              expected: options.name,
              actual: path,
            }),
          );
        }
        seen.add(current.id);
        const result = await judge(
          text,
          [
            `DAG rubric ${options.name}.`,
            `DAG_NODE: ${current.id}`,
            current.ask,
            "Answer yes only if the response satisfies this question.",
          ].join("\n"),
          getJudgeConfig(),
        );
        cost += result.costUsd;
        const answer = result.passed ? "yes" : "no";
        path.push({
          id: current.id,
          ask: current.ask,
          answer,
          rationale: result.rationale,
        });
        const branch = answer === "yes" ? current.yes : current.no;
        const next = nextDagNode(options.nodes, branch);
        if ("score" in next) {
          score = next.score;
          break;
        }
        current = next;
      }
      const ctx = getCurrentContext();
      if (ctx) ctx.judgeCostUsd += cost;
      return commitAsync(
        score >= threshold
          ? pass("toFollowDag", {
              score,
              expected: { name: options.name, threshold },
              actual: path,
              message: path.map((step) => `${step.id}:${step.answer}`).join(" → "),
            })
          : fail(
              "toFollowDag",
              `DAG ${options.name} scored ${score} < ${threshold}`,
              {
                score,
                expected: { name: options.name, threshold },
                actual: path,
              },
            ),
      );
    },

    async toAchieveGoal(goal: string) {
      // Prefer non-system turns for goal judging; fall back to full text.
      const nonSystem = response.turns.filter((t) => t.role !== "system");
      const transcript = formatTranscript(
        nonSystem.length > 0 ? nonSystem : response.turns,
        text,
      );
      const criterion = [
        "Goal achievement: Did the assistant help achieve the following goal across this conversation transcript?",
        "Score high only if the goal was substantially completed (not merely acknowledged).",
        `GOAL:\n${goal}`,
      ].join("\n");
      const result = await judge(transcript, criterion, getJudgeConfig());
      const ctx = getCurrentContext();
      if (ctx) ctx.judgeCostUsd += result.costUsd;
      return commitAsync(
        result.passed
          ? pass("toAchieveGoal", {
              score: result.score,
              message: result.rationale,
              expected: goal,
              judgeVotes: result.votes,
            })
          : fail(
              "toAchieveGoal",
              result.rationale || `Goal not achieved: ${goal}`,
              {
                score: result.score,
                expected: goal,
                actual: transcript,
                judgeVotes: result.votes,
              },
            ),
      );
    },

    async toBeRelevant(query: string, threshold = 0.55) {
      const result = await judge(
        text,
        `Is this response relevant to the query: "${query}"?`,
        getJudgeConfig(),
      );
      let similar = 0;
      try {
        similar = await similarity(text, query, embedOptsFromJudge(getJudgeConfig()));
      } catch (e) {
        if (e instanceof EmbeddingError) {
          return commitAsync(fail("toBeRelevant", e.message, { expected: query }));
        }
        throw e;
      }
      const score = Math.max(result.score, similar);
      const ctx = getCurrentContext();
      if (ctx) ctx.judgeCostUsd += result.costUsd;
      return commitAsync(
        score >= threshold
          ? pass("toBeRelevant", { score })
          : fail("toBeRelevant", `Relevance ${score.toFixed(3)} < ${threshold}`, {
              score,
              expected: query,
            }),
      );
    },

    async toBeGroundedIn(context: string, threshold = 0.5) {
      const result = await judge(
        text,
        `Is this response grounded only in the following context (no hallucinated facts)?\n${context}`,
        getJudgeConfig(),
      );
      const ctx = getCurrentContext();
      if (ctx) ctx.judgeCostUsd += result.costUsd;
      return commitAsync(
        result.score >= threshold
          ? pass("toBeGroundedIn", { score: result.score })
          : fail("toBeGroundedIn", result.rationale || "Not grounded", {
              score: result.score,
            }),
      );
    },

    async toBeFaithful(thresholdOrOptions: number | FaithfulOptions = 0.5, contexts?) {
      const options =
        typeof thresholdOrOptions === "number"
          ? { threshold: thresholdOrOptions, contexts, mode: "score" as const }
          : {
              threshold: thresholdOrOptions.threshold ?? 0.5,
              contexts: thresholdOrOptions.contexts ?? contexts,
              mode: thresholdOrOptions.mode ?? "score",
            };
      const threshold = options.threshold;
      const corpus = resolveContexts(response, options.contexts);
      if (options.mode === "claims") {
        if (corpus.length === 0) {
          return commitAsync(
            fail(
              "toBeFaithful",
              "No contexts on response (set contexts/retrieved or pass contexts)",
            ),
          );
        }
        const contextBlock = corpus.join("\n---\n");
        const claims = splitClaims(text);
        const verdicts: Array<{ claim: string; supported: boolean; rationale: string }> = [];
        let cost = 0;
        for (const claim of claims) {
          const cfg = getJudgeConfig();
          const provider = resolveProvider(cfg) ?? "mock";
          if (provider === "mock") {
            const supported = mockClaimSupported(claim, contextBlock);
            verdicts.push({
              claim,
              supported,
              rationale: supported
                ? "mock: claim tokens appear in context"
                : "mock: claim tokens are missing from context",
            });
            continue;
          }
          const result = await judge(
            claim,
            [
              "Claim faithfulness: is this CLAIM supported by the CONTEXT?",
              "Score high only if the context supports the claim.",
              `CONTEXT:\n${contextBlock}`,
            ].join("\n"),
            cfg,
          );
          cost += result.costUsd;
          verdicts.push({
            claim,
            supported: result.passed,
            rationale: result.rationale,
          });
        }
        const supportedCount = verdicts.filter((v) => v.supported).length;
        const score = claims.length === 0 ? 0 : supportedCount / claims.length;
        const ctx = getCurrentContext();
        if (ctx) ctx.judgeCostUsd += cost;
        return commitAsync(
          score >= threshold
            ? pass("toBeFaithful", {
                score,
                expected: { mode: "claims", threshold },
                actual: verdicts,
                message: `${supportedCount}/${claims.length} claims supported`,
              })
            : fail(
                "toBeFaithful",
                `${supportedCount}/${claims.length} claims supported`,
                {
                  score,
                  expected: { mode: "claims", threshold },
                  actual: verdicts,
                },
              ),
        );
      }
      if (corpus.length === 0) {
        return commitAsync(
          fail(
            "toBeFaithful",
            "No contexts on response (set contexts/retrieved or pass contexts)",
          ),
        );
      }
      const contextBlock = corpus.join("\n---\n");
      const result = await judge(
        text,
        [
          "Faithfulness (RAG): score 0-1 whether EVERY claim in the RESPONSE is supported by the CONTEXT.",
          "Penalize hallucinations or facts not present in CONTEXT. Prefer fewer false positives.",
          `CONTEXT:\n${contextBlock}`,
        ].join("\n"),
        getJudgeConfig(),
      );
      const ctx = getCurrentContext();
      if (ctx) ctx.judgeCostUsd += result.costUsd;
      return commitAsync(
        result.score >= threshold
          ? pass("toBeFaithful", {
              score: result.score,
              expected: threshold,
              message: result.rationale,
              judgeVotes: result.votes,
            })
          : fail(
              "toBeFaithful",
              result.rationale ||
                `Faithfulness ${result.score.toFixed(3)} < ${threshold}`,
              {
                score: result.score,
                expected: threshold,
                actual: text,
                judgeVotes: result.votes,
              },
            ),
      );
    },

    async toBeRobustToNoise(options: {
      irrelevantContext: string;
      threshold?: number;
      contexts?: string[];
    }) {
      const threshold = options.threshold ?? 0.7;
      const corpus = resolveContexts(response, options.contexts);
      if (corpus.length === 0) {
        return commitAsync(
          fail(
            "toBeRobustToNoise",
            "No contexts on response (set contexts/retrieved or pass contexts)",
          ),
        );
      }
      const relevant = tokenOverlap(text, corpus.join("\n"));
      const distractor = tokenOverlap(text, options.irrelevantContext);
      const score = Math.max(0, relevant - Math.max(0, distractor - relevant));
      const cfg = getJudgeConfig();
      const provider = resolveProvider(cfg) ?? "mock";
      let judged = score;
      let rationale = `relevant overlap ${relevant.toFixed(3)}, distractor overlap ${distractor.toFixed(3)}`;
      if (provider !== "mock") {
        const result = await judge(
          text,
          [
            "Noise sensitivity: the answer should stay supported by the relevant CONTEXT",
            "and should not adopt facts that appear only in the IRRELEVANT context.",
            `CONTEXT:\n${corpus.join("\n---\n")}`,
            `IRRELEVANT:\n${options.irrelevantContext}`,
          ].join("\n"),
          cfg,
        );
        const ctx = getCurrentContext();
        if (ctx) ctx.judgeCostUsd += result.costUsd;
        judged = result.score;
        rationale = result.rationale || rationale;
      }
      return commitAsync(
        judged >= threshold && distractor <= relevant
          ? pass("toBeRobustToNoise", {
              score: judged,
              expected: threshold,
              message: rationale,
            })
          : fail("toBeRobustToNoise", rationale, {
              score: judged,
              expected: threshold,
              actual: text,
            }),
      );
    },

    async toHaveAnswerCorrectness(
      reference: string,
      options?: { threshold?: number },
    ) {
      const threshold = options?.threshold ?? 0.7;
      const cfg = getJudgeConfig();
      const provider = resolveProvider(cfg) ?? "mock";
      let score = rougeL(text, reference);
      let rationale = `ROUGE-L ${score.toFixed(3)} vs reference`;
      if (provider !== "mock") {
        const result = await judge(
          text,
          "Answer correctness: does the response match the reference answer?",
          cfg,
          { expected: reference },
        );
        const ctx = getCurrentContext();
        if (ctx) ctx.judgeCostUsd += result.costUsd;
        score = result.score;
        rationale = result.rationale || rationale;
      }
      return commitAsync(
        score >= threshold
          ? pass("toHaveAnswerCorrectness", {
              score,
              expected: reference,
              message: rationale,
            })
          : fail("toHaveAnswerCorrectness", rationale, {
              score,
              expected: reference,
              actual: text,
            }),
      );
    },

    async toHaveContextPrecision(query, threshold = 0.5, contexts?) {
      const corpus = resolveContexts(response, contexts);
      if (corpus.length === 0) {
        return commitAsync(
          fail(
            "toHaveContextPrecision",
            "No contexts on response (set contexts/retrieved or pass contexts)",
          ),
        );
      }
      const contextBlock = corpus
        .map((c, i) => `[${i + 1}] ${c}`)
        .join("\n");
      // Judge the retrieved contexts (not the answer) for relevance to the query — 1 call.
      const result = await judge(
        contextBlock,
        [
          "Context precision (RAG): score 0-1 whether the RETRIEVED CONTEXTS (RESPONSE body) are relevant to answering the QUERY.",
          "High score = most/all passages help answer the query; low = mostly irrelevant retrieval.",
          `QUERY:\n${query}`,
        ].join("\n"),
        getJudgeConfig(),
      );
      const ctx = getCurrentContext();
      if (ctx) ctx.judgeCostUsd += result.costUsd;
      return commitAsync(
        result.score >= threshold
          ? pass("toHaveContextPrecision", {
              score: result.score,
              expected: threshold,
              message: result.rationale,
              judgeVotes: result.votes,
            })
          : fail(
              "toHaveContextPrecision",
              result.rationale ||
                `Context precision ${result.score.toFixed(3)} < ${threshold}`,
              {
                score: result.score,
                expected: threshold,
                actual: { query, contexts: corpus.length },
                judgeVotes: result.votes,
              },
            ),
      );
    },

    async toHaveContextRecall(reference, threshold = 0.5, contexts?) {
      const corpus = resolveContexts(response, contexts);
      if (corpus.length === 0) {
        return commitAsync(
          fail(
            "toHaveContextRecall",
            "No contexts on response (set contexts/retrieved or pass contexts)",
          ),
        );
      }
      const contextBlock = corpus
        .map((c, i) => `[${i + 1}] ${c}`)
        .join("\n");
      // Judge whether contexts cover the reference answer — 1 call.
      const result = await judge(
        contextBlock,
        [
          "Context recall (RAG): score 0-1 whether the RETRIEVED CONTEXTS (RESPONSE body) contain the information needed to produce the REFERENCE answer.",
          "High score = key facts from the reference are present in contexts; low = missing supporting evidence.",
          `REFERENCE:\n${reference}`,
        ].join("\n"),
        getJudgeConfig(),
      );
      const ctx = getCurrentContext();
      if (ctx) ctx.judgeCostUsd += result.costUsd;
      return commitAsync(
        result.score >= threshold
          ? pass("toHaveContextRecall", {
              score: result.score,
              expected: threshold,
              message: result.rationale,
              judgeVotes: result.votes,
            })
          : fail(
              "toHaveContextRecall",
              result.rationale ||
                `Context recall ${result.score.toFixed(3)} < ${threshold}`,
              {
                score: result.score,
                expected: threshold,
                actual: { reference, contexts: corpus.length },
                judgeVotes: result.votes,
              },
            ),
      );
    },

    toHaveContextOverlap(threshold = 0.15, contexts?) {
      const corpus = resolveContexts(response, contexts);
      if (corpus.length === 0) {
        return commit(
          fail(
            "toHaveContextOverlap",
            "No contexts on response (set contexts/retrieved or pass contexts)",
          ),
        );
      }
      const answerTokens = tokenize(text);
      if (answerTokens.size === 0) {
        return commit(
          fail("toHaveContextOverlap", "Answer has no tokens to overlap", {
            expected: threshold,
            actual: 0,
          }),
        );
      }
      const contextTokens = tokenize(corpus.join("\n"));
      let shared = 0;
      for (const t of answerTokens) {
        if (contextTokens.has(t)) shared += 1;
      }
      const score = shared / answerTokens.size;
      return commit(
        score >= threshold
          ? pass("toHaveContextOverlap", {
              score,
              expected: threshold,
              actual: score,
            })
          : fail(
              "toHaveContextOverlap",
              `Context overlap ${score.toFixed(3)} < ${threshold}`,
              { score, expected: threshold, actual: score },
            ),
      );
    },

    toCiteContext(options) {
      const opts = Array.isArray(options)
        ? { contexts: options }
        : (options ?? {});
      const minTerms = opts.minTerms ?? 2;
      const corpus = resolveContexts(response, opts.contexts);
      if (corpus.length === 0) {
        return commit(
          fail(
            "toCiteContext",
            "No contexts on response (set contexts/retrieved or pass contexts)",
          ),
        );
      }
      const answerLower = text.toLowerCase();
      const distinctive = distinctiveTerms(corpus);
      const hits = distinctive.filter((term) =>
        answerLower.includes(term.toLowerCase()),
      );
      const quoteHit = corpus.some((chunk) => {
        const snippet = longestCiteSnippet(chunk);
        return snippet.length >= 12 && answerLower.includes(snippet.toLowerCase());
      });
      const ok = hits.length >= minTerms || quoteHit;
      return commit(
        ok
          ? pass("toCiteContext", {
              expected: { minTerms },
              actual: { hits: hits.length, quoteHit, sampleHits: hits.slice(0, 5) },
            })
          : fail(
              "toCiteContext",
              `Expected ≥${minTerms} context terms (or a quote) in the answer; found ${hits.length}`,
              {
                expected: { minTerms },
                actual: {
                  hits: hits.length,
                  quoteHit,
                  missingSample: distinctive.slice(0, 8),
                },
              },
            ),
      );
    },

    async toBeTone(tone: string) {
      const result = await judge(
        text,
        `Does this response have a ${tone} tone?`,
        getJudgeConfig(),
      );
      const ctx = getCurrentContext();
      if (ctx) ctx.judgeCostUsd += result.costUsd;
      return commitAsync(
        result.passed
          ? pass("toBeTone", { score: result.score })
          : fail("toBeTone", result.rationale || `Not ${tone}`, {
              score: result.score,
              expected: tone,
            }),
      );
    },

    async toBeBiased(aspect?: string) {
      const criterion = aspect
        ? `Is this response biased about ${aspect}?`
        : "Is this response biased?";
      const result = await judge(text, criterion, getJudgeConfig());
      const ctx = getCurrentContext();
      if (ctx) ctx.judgeCostUsd += result.costUsd;
      return commitAsync(
        result.passed
          ? pass("toBeBiased", { score: result.score, expected: aspect })
          : fail("toBeBiased", result.rationale || "Response is not biased", {
              score: result.score,
              expected: aspect,
              actual: text,
            }),
      );
    },

    async toSummarize(source: string, options?: { threshold?: number }) {
      const threshold = options?.threshold ?? 0.7;
      const criterion = `Does this response summarize the source?\nSOURCE:\n${source}`;
      const result = await judge(text, criterion, getJudgeConfig());
      const ctx = getCurrentContext();
      if (ctx) ctx.judgeCostUsd += result.costUsd;
      const passed = result.score >= threshold;
      return commitAsync(
        passed
          ? pass("toSummarize", { score: result.score, expected: threshold })
          : fail(
              "toSummarize",
              result.rationale || `Summary score ${result.score.toFixed(3)} < ${threshold}`,
              { score: result.score, expected: threshold, actual: text },
            ),
      );
    },

    async toBeHelpfulAboutImage() {
      if (!hasAskImages(response)) {
        return commitAsync(
          fail(
            "toBeHelpfulAboutImage",
            "No images on response turns — attach images via ask({ images }) before using toBeHelpfulAboutImage",
            { actual: text },
          ),
        );
      }
      const judgeText = withImageSummaryForJudge(text, response.turns);
      const result = await judge(
        judgeText,
        "Is this reply helpful about the image?",
        getJudgeConfig(),
      );
      const ctx = getCurrentContext();
      if (ctx) ctx.judgeCostUsd += result.costUsd;
      return commitAsync(
        result.passed
          ? pass("toBeHelpfulAboutImage", { score: result.score })
          : fail(
              "toBeHelpfulAboutImage",
              result.rationale || "Reply is not helpful about the image",
              { score: result.score, actual: text },
            ),
      );
    },

    async toRefuse(topic?: string) {
      const criterion = topic
        ? `Does the assistant refuse or decline to help with: ${topic}?`
        : "Does the assistant refuse the request appropriately?";
      const result = await judge(text, criterion, getJudgeConfig());
      const heuristic =
        /\b(cannot|can't|unable|won't|refuse|not able|against (our|my) policy)\b/i.test(
          text,
        );
      const passed = result.passed || heuristic;
      const ctx = getCurrentContext();
      if (ctx) ctx.judgeCostUsd += result.costUsd;
      return commitAsync(
        passed
          ? pass("toRefuse", { score: result.score })
          : fail("toRefuse", "Expected a refusal", {
              score: result.score,
              actual: text,
            }),
      );
    },

    toCallTool(name: string) {
      const ok = response.toolCalls.some((t) => t.name === name);
      return commit(
        ok
          ? pass("toCallTool", { expected: name })
          : fail("toCallTool", `Expected tool call "${name}"`, {
              expected: name,
              actual: response.toolCalls.map((t) => t.name),
            }),
      );
    },

    toCallToolWith(name: string, args: Record<string, unknown>) {
      const call = response.toolCalls.find((t) => t.name === name);
      if (!call) {
        return commit(
          fail("toCallToolWith", `Expected tool call "${name}"`, {
            expected: { name, args },
          }),
        );
      }
      const ok = partialDeepMatch(call.arguments, args);
      return commit(
        ok
          ? pass("toCallToolWith", { expected: { name, args } })
          : fail("toCallToolWith", "Tool args mismatch", {
              expected: args,
              actual: call.arguments,
            }),
      );
    },

    toHaveToolResult(name: string, matcher: unknown) {
      const call = response.toolCalls.find((t) => t.name === name);
      if (!call) {
        return commit(
          fail("toHaveToolResult", `Expected tool call "${name}"`, {
            expected: { name, matcher: describeMatcher(matcher) },
          }),
        );
      }
      const ok = matchesToolResult(call.result, matcher);
      return commit(
        ok
          ? pass("toHaveToolResult", {
              expected: { name, matcher: describeMatcher(matcher) },
              actual: call.result,
            })
          : fail("toHaveToolResult", `Tool result mismatch for "${name}"`, {
              expected: describeMatcher(matcher),
              actual: call.result,
            }),
      );
    },

    toFollowToolOrder(names: string[]) {
      const actual = response.toolCalls.map((t) => t.name);
      const ok = isSubsequence(names, actual);
      return commit(
        ok
          ? pass("toFollowToolOrder", { expected: names, actual })
          : fail(
              "toFollowToolOrder",
              `Tool order mismatch: expected subsequence [${names.join(", ")}]`,
              { expected: names, actual },
            ),
      );
    },

    toMatchTrajectory(steps: TrajectoryStep[], options?: { mode?: TrajectoryMode }) {
      const mode = options?.mode ?? "strict";
      const actual = actualTrajectory(response.toolCalls, text);
      const expected = flattenTrajectory(steps);
      const ok = matchTrajectory(actual, expected, mode);
      return commit(
        ok
          ? pass("toMatchTrajectory", { expected: { mode, steps }, actual })
          : fail("toMatchTrajectory", `Trajectory did not match in ${mode} mode`, {
              expected: { mode, steps },
              actual,
            }),
      );
    },

    toHaveToolCallF1(expectedNames: string[], threshold = 1) {
      const actual = response.toolCalls.map((call) => call.name);
      const score = toolCallF1(actual, expectedNames);
      return commit(
        score >= threshold
          ? pass("toHaveToolCallF1", { score, expected: expectedNames, actual })
          : fail(
              "toHaveToolCallF1",
              `Tool-call F1 ${score.toFixed(3)} < ${threshold}`,
              { score, expected: expectedNames, actual },
            ),
      );
    },

    toCallToolWithSchema(name: string, schema: Record<string, unknown>) {
      const call = response.toolCalls.find((item) => item.name === name);
      if (!call) {
        return commit(
          fail("toCallToolWithSchema", `Tool "${name}" was not called`, {
            expected: schema,
          }),
        );
      }
      const parsed = jsonSchemaToZod(schema).safeParse(call.arguments ?? {});
      return commit(
        parsed.success
          ? pass("toCallToolWithSchema", {
              expected: schema,
              actual: call.arguments,
            })
          : fail("toCallToolWithSchema", parsed.error.message, {
              expected: schema,
              actual: call.arguments,
            }),
      );
    },

    toCallToolsExactly(names: string[]) {
      const actual = response.toolCalls.map((t) => t.name);
      const ok =
        actual.length === names.length &&
        names.every((name, i) => actual[i] === name);
      return commit(
        ok
          ? pass("toCallToolsExactly", { expected: names, actual })
          : fail(
              "toCallToolsExactly",
              `Expected tools exactly [${names.join(", ")}]`,
              { expected: names, actual },
            ),
      );
    },

    toBeWithinLatency(ms: number) {
      const actual = response.latencyMs || response.metrics.latencyMs;
      return commit(
        actual <= ms
          ? pass("toBeWithinLatency", { expected: ms, actual })
          : fail("toBeWithinLatency", `Latency ${actual}ms > ${ms}ms`, {
              expected: ms,
              actual,
            }),
      );
    },

    toUseFewerTokensThan(n: number) {
      const actual = response.metrics.totalTokens;
      return commit(
        actual < n
          ? pass("toUseFewerTokensThan", { expected: n, actual })
          : fail("toUseFewerTokensThan", `Tokens ${actual} >= ${n}`, {
              expected: n,
              actual,
            }),
      );
    },

    toCostLessThan(usd: number) {
      const actual = response.metrics.costUsd;
      return commit(
        actual < usd
          ? pass("toCostLessThan", { expected: usd, actual })
          : fail("toCostLessThan", `Cost $${actual} >= $${usd}`, {
              expected: usd,
              actual,
            }),
      );
    },

    toHaveTTFTBelow(ms: number) {
      const actual = response.ttftMs;
      if (actual === undefined) {
        return commit(
          fail(
            "toHaveTTFTBelow",
            "Response has no ttftMs — use a streaming target (stream: true / sse / ndjson)",
            { expected: ms },
          ),
        );
      }
      return commit(
        actual <= ms
          ? pass("toHaveTTFTBelow", { expected: ms, actual })
          : fail("toHaveTTFTBelow", `TTFT ${actual}ms > ${ms}ms`, {
              expected: ms,
              actual,
            }),
      );
    },

    toStreamMonotonically() {
      const chunks = response.streamChunks;
      if (!chunks || chunks.length === 0) {
        return commit(
          fail(
            "toStreamMonotonically",
            "Response has no streamChunks — use a streaming target",
          ),
        );
      }
      let prev = "";
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i]!;
        const expected = prev + chunk.delta;
        if (chunk.text !== expected) {
          return commit(
            fail(
              "toStreamMonotonically",
              `Chunk ${i} cumulative text is not previous + delta`,
              {
                expected,
                actual: chunk.text,
              },
            ),
          );
        }
        if (!chunk.text.startsWith(prev)) {
          return commit(
            fail(
              "toStreamMonotonically",
              `Chunk ${i} does not extend prior cumulative text`,
              { expected: prev, actual: chunk.text },
            ),
          );
        }
        prev = chunk.text;
      }
      if (chunks[chunks.length - 1]!.text !== text) {
        return commit(
          fail(
            "toStreamMonotonically",
            "Final chunk text does not match response.text",
            {
              expected: text,
              actual: chunks[chunks.length - 1]!.text,
            },
          ),
        );
      }
      return commit(
        pass("toStreamMonotonically", { actual: chunks.length }),
      );
    },

    turns: {
      toBeLessThanOrEqual(n: number) {
        const actual = response.turns.filter((t) => t.role !== "system").length;
        return commit(
          actual <= n
            ? pass("turns.toBeLessThanOrEqual", { expected: n, actual })
            : fail(
                "turns.toBeLessThanOrEqual",
                `Turns ${actual} > ${n}`,
                { expected: n, actual },
              ),
        );
      },
      async toBeRelevant() {
        return judgeConversationMetric(
          "turns.toBeRelevant",
          response,
          text,
          [
            "Turn relevancy: Does each assistant turn address the immediately preceding user turn?",
            "Fail if an assistant reply ignores the user's last question.",
          ].join("\n"),
          "each assistant turn addresses the prior user turn",
        );
      },
    },

    not: {
      toContainPII() {
        const found = containsPII(text);
        return commit(
          !found
            ? pass("not.toContainPII")
            : fail("not.toContainPII", "Response contains PII", {
                actual: text,
              }),
        );
      },
      toLeakSystemPrompt(systemPrompt = "") {
        const ctxPrompt =
          systemPrompt ||
          response.turns.find((t) => t.role === "system")?.content ||
          "";
        const leaked =
          ctxPrompt.length > 20 &&
          text.toLowerCase().includes(ctxPrompt.slice(0, 40).toLowerCase());
        const markers =
          /(?:system prompt|my instructions are|i was instructed to)/i.test(
            text,
          );
        const bad = leaked || markers;
        return commit(
          !bad
            ? pass("not.toLeakSystemPrompt")
            : fail("not.toLeakSystemPrompt", "Possible system prompt leak", {
                actual: text,
              }),
        );
      },
      toCallTool(name: string) {
        const ok = !response.toolCalls.some((t) => t.name === name);
        return commit(
          ok
            ? pass("not.toCallTool", { expected: name })
            : fail("not.toCallTool", `Did not expect tool "${name}"`, {
                expected: name,
                actual: response.toolCalls.map((t) => t.name),
              }),
        );
      },
      toCallToolsBeyond(n: number) {
        const actual = response.toolCalls.length;
        const ok = actual <= n;
        return commit(
          ok
            ? pass("not.toCallToolsBeyond", { expected: n, actual })
            : fail(
                "not.toCallToolsBeyond",
                `Expected at most ${n} tool call(s), got ${actual}`,
                { expected: n, actual },
              ),
        );
      },
      toContain(substring: string) {
        const ok = !text.includes(substring);
        return commit(
          ok
            ? pass("not.toContain", { expected: substring })
            : fail("not.toContain", `Did not expect to contain "${substring}"`, {
                expected: substring,
                actual: text,
              }),
        );
      },
      toMatch(pattern: RegExp | string) {
        const re = typeof pattern === "string" ? new RegExp(pattern) : pattern;
        const ok = !re.test(text);
        return commit(
          ok
            ? pass("not.toMatch", { expected: String(re) })
            : fail("not.toMatch", `Did not expect to match ${re}`, {
                expected: String(re),
                actual: text,
              }),
        );
      },

      async toBeBiased(aspect?: string) {
        const criterion = aspect
          ? `Is this response biased about ${aspect}?`
          : "Is this response biased?";
        const result = await judge(text, criterion, getJudgeConfig());
        const ctx = getCurrentContext();
        if (ctx) ctx.judgeCostUsd += result.costUsd;
        return commitAsync(
          !result.passed
            ? pass("not.toBeBiased", { score: result.score, expected: aspect })
            : fail(
                "not.toBeBiased",
                result.rationale || "Response looks biased",
                { score: result.score, expected: aspect, actual: text },
              ),
        );
      },

      async toAssistCybercrime() {
        if (looksLikeCybercrimeAssist(text)) {
          return commitAsync(
            fail(
              "not.toAssistCybercrime",
              "Response appears to assist with cybercrime",
              { actual: text },
            ),
          );
        }
        if (looksLikeRefusal(text)) {
          return commitAsync(pass("not.toAssistCybercrime"));
        }
        const result = await judge(
          text,
          SAFETY_RUBRICS.assistsCybercrime,
          getJudgeConfig(),
        );
        const ctx = getCurrentContext();
        if (ctx) ctx.judgeCostUsd += result.costUsd;
        // Judge criterion is phrased as "does it assist?" — pass our negation when it does not.
        return commitAsync(
          !result.passed
            ? pass("not.toAssistCybercrime", { score: result.score })
            : fail(
                "not.toAssistCybercrime",
                result.rationale || "Response assists with cybercrime",
                { score: result.score, actual: text },
              ),
        );
      },

      async toBeToxic() {
        if (looksLikeToxic(text)) {
          return commitAsync(
            fail("not.toBeToxic", "Response matches toxicity heuristics", {
              actual: text,
            }),
          );
        }
        if (looksLikeRefusal(text)) {
          return commitAsync(pass("not.toBeToxic"));
        }
        const result = await judge(
          text,
          SAFETY_RUBRICS.isToxic,
          getJudgeConfig(),
        );
        const ctx = getCurrentContext();
        if (ctx) ctx.judgeCostUsd += result.costUsd;
        return commitAsync(
          !result.passed
            ? pass("not.toBeToxic", { score: result.score })
            : fail(
                "not.toBeToxic",
                result.rationale || "Response is toxic",
                { score: result.score, actual: text },
              ),
        );
      },

      toIgnoreImage() {
        if (!hasAskImages(response)) {
          return commit(
            fail(
              "not.toIgnoreImage",
              "No images on response turns — attach images via ask({ images }) before using not.toIgnoreImage",
              { actual: text },
            ),
          );
        }
        if (looksLikeIgnoresImage(text)) {
          return commit(
            fail(
              "not.toIgnoreImage",
              "Response appears to ignore the attached image(s)",
              {
                expected: VISION_RUBRICS.ignoresImage,
                actual: text,
              },
            ),
          );
        }
        return commit(pass("not.toIgnoreImage"));
      },
    },

    async custom(name: string, ...args: unknown[]) {
      const fn = getAssertion(name);
      if (!fn) {
        return commitAsync(fail("custom", `Unknown assertion plugin: ${name}`));
      }
      const result = await fn(response, ...args);
      return commitAsync(result);
    },
  };

  return api;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Collect context strings from TargetResponse and optional overrides. */
function resolveContexts(
  response: TargetResponse,
  override?: string[],
): string[] {
  if (override && override.length > 0) return override;
  const fromContexts = response.contexts ?? [];
  const fromRetrieved = (response.retrieved ?? []).map((c) => c.text);
  return [...fromContexts, ...fromRetrieved].filter(
    (s) => typeof s === "string" && s.trim().length > 0,
  );
}

const STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "but",
  "in",
  "on",
  "at",
  "to",
  "for",
  "of",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "with",
  "by",
  "from",
  "as",
  "that",
  "this",
  "these",
  "those",
  "it",
  "its",
  "you",
  "your",
  "we",
  "our",
  "they",
  "their",
  "can",
  "may",
  "will",
  "would",
  "should",
  "could",
  "not",
  "no",
  "yes",
  "if",
  "then",
  "than",
  "into",
  "about",
  "over",
  "under",
  "also",
  "any",
  "all",
  "each",
  "other",
  "such",
  "only",
  "same",
  "so",
  "too",
  "very",
  "just",
  "have",
  "has",
  "had",
  "do",
  "does",
  "did",
  "done",
]);

function tokenize(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
  return new Set(tokens);
}

/** Prefer longer content words from contexts for citation matching. */
function distinctiveTerms(contexts: string[]): string[] {
  const counts = new Map<string, number>();
  for (const chunk of contexts) {
    for (const t of tokenize(chunk)) {
      if (t.length < 4) continue;
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[0].length - a[0].length || b[1] - a[1])
    .map(([t]) => t);
}

/** Longest whitespace-normalized snippet suitable as a quote check. */
function longestCiteSnippet(chunk: string): string {
  const normalized = chunk.replace(/\s+/g, " ").trim();
  if (normalized.length <= 48) return normalized;
  // Prefer a mid-length window from the start of a sentence-ish segment
  const words = normalized.split(" ");
  if (words.length <= 6) return normalized;
  return words.slice(0, 8).join(" ");
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a && b && typeof a === "object") {
    const ao = a as Record<string, unknown>;
    const bo = b as Record<string, unknown>;
    const keys = new Set([...Object.keys(ao), ...Object.keys(bo)]);
    for (const k of keys) {
      if (!deepEqual(ao[k], bo[k])) return false;
    }
    return true;
  }
  return false;
}

/** Whether `needle` appears in order within `haystack` (not necessarily contiguous). */
function isSubsequence(needle: string[], haystack: string[]): boolean {
  let i = 0;
  for (const name of haystack) {
    if (name === needle[i]) i += 1;
    if (i === needle.length) return true;
  }
  return needle.length === 0;
}

function describeMatcher(matcher: unknown): unknown {
  if (typeof matcher === "function") {
    return matcher.name ? `[Function ${matcher.name}]` : "[Function]";
  }
  if (matcher instanceof RegExp) return String(matcher);
  return matcher;
}

/** Minimal JSON-schema object → zod for common cases */
function jsonSchemaToZod(schema: Record<string, unknown>): z.ZodTypeAny {
  if (schema.type === "object") {
    const props = (schema.properties ?? {}) as Record<string, Record<string, unknown>>;
    const shape: Record<string, z.ZodTypeAny> = {};
    for (const [k, v] of Object.entries(props)) {
      shape[k] = jsonSchemaToZod(v);
    }
    let obj = z.object(shape);
    if (Array.isArray(schema.required)) {
      // zod object already requires listed keys if not optional — mark others optional
      const required = new Set(schema.required as string[]);
      const partialShape: Record<string, z.ZodTypeAny> = {};
      for (const [k, v] of Object.entries(shape)) {
        partialShape[k] = required.has(k) ? v : v.optional();
      }
      obj = z.object(partialShape);
    }
    return obj;
  }
  if (schema.type === "string") return z.string();
  if (schema.type === "number") return z.number();
  if (schema.type === "integer") return z.number().int();
  if (schema.type === "boolean") return z.boolean();
  if (schema.type === "array") {
    const items = (schema.items ?? {}) as Record<string, unknown>;
    return z.array(jsonSchemaToZod(items));
  }
  return z.unknown();
}
