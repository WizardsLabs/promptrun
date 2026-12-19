# expect

Guides: [Assertions](/guide/assertions) · [Judge & embeddings](/guide/judge-embeddings) · [RAG testing](/guide/rag)

```ts
import {
  expect,
  AssertionError,
  formatTranscript,
  registerAssertion,
  matchPartial,
  partialDeepMatch,
  matchesToolResult,
} from "@wizardslabs/promptrun";

expect(value: TargetResponse | ConversationHandle | string | unknown): ExpectAPI
formatTranscript(turns, fallbackText?): string
```

`expect` accepts a `TargetResponse`, a `ConversationHandle` from `startConversation()`, or coerces other values into a synthetic response (`text`, empty tools/metrics). For a conversation, `text` becomes the full `role: content` transcript (`formatTranscript(getTurns())`), so `toSatisfy` / `toMention` judge the whole dialog. Failures throw `AssertionError` (with `assertion: AssertionResult`) and record the result on the current test.

Async judge / embedding methods **must** be `await`ed.

Runnable offline catalog: [`examples/support-bot/tests/api-surface.llm.ts`](https://github.com/WizardsLabs/promptrun/blob/main/examples/support-bot/tests/api-surface.llm.ts). RAG offline: [`examples/rag-faq`](https://github.com/WizardsLabs/promptrun/tree/main/examples/rag-faq). Agent tools (trajectory + results + conversation expects): [`examples/agent-tools`](https://github.com/WizardsLabs/promptrun/tree/main/examples/agent-tools).

## Deterministic content

| Method | Sync | Checks |
|--------|------|--------|
| `toContain(substring)` | yes | Substring present |
| `toHaveTranscriptContaining(substring)` | yes | Substring in `transcript`, or `text` when no transcript is set |
| `toMatch(pattern)` | yes | `RegExp` or string → `RegExp` |
| `toEqual(expected)` | yes | Deep equal; parses JSON text when `expected` is non-string |
| `toEqualIgnoringCase(expected)` | yes | Case-insensitive string equality |
| `toStartWith(prefix)` | yes | Response text starts with `prefix` |
| `toHaveRougeL(reference, threshold?)` | yes | ROUGE-L F1 vs reference (default `0.7`) |
| `toHaveLevenshteinAtMost(reference, max)` | yes | Edit distance ≤ `max` |
| `toMention(...keywords)` | yes | Case-insensitive includes for every keyword |
| `toMentionInTurn(index, ...keywords)` | yes | Keywords in `turns[index]` (0-based; works on `TargetResponse` or `expect(convo)`) |
| `not.toContain(substring)` | yes | Substring absent |
| `not.toMatch(pattern)` | yes | Pattern does not match |

## Structured JSON

| Method | Sync | Checks |
|--------|------|--------|
| `toBeValidJson()` | yes | `JSON.parse` succeeds |
| `toMatchSchema(schema)` | yes | Zod schema **or** JSON Schema object |
| `toHaveFields(...fields)` | yes | Parsed object has each key |

## RAG (deterministic)

Uses `response.contexts` / `response.retrieved`, or an explicit contexts override. See [RAG testing](/guide/rag).

| Method | Default | Notes |
|--------|---------|-------|
| `toHaveContextOverlap(threshold?, contexts?)` | threshold `0.15` | Fraction of answer tokens also in contexts |
| `toCiteContext({ minTerms?, contexts? })` | `minTerms` `2` | Distinctive context terms or a contiguous quote in the answer |

## RAG (named judge metrics)

Each method is **one** judge call (not Ragas-style multi-call decomposition). Costs roll into `judgeCostUsd`; use `judge.provider: "mock"` offline. See [RAG testing](/guide/rag) for the cost callout.

| Method | Default threshold | Notes |
|--------|-------------------|-------|
| `toBeFaithful(threshold?, contexts?)` | `0.5` | Answer claims supported by contexts. `{ mode: "claims" }` scores each claim |
| `toBeRobustToNoise({ irrelevantContext, threshold? })` | `0.7` | Answer stays tied to relevant context when a distractor is present |
| `toHaveAnswerCorrectness(reference, { threshold? })` | `0.7` | Answer matches a reference |
| `toHaveContextPrecision(query, threshold?, contexts?)` | `0.5` | Retrieved contexts relevant to `query` |
| `toHaveContextRecall(reference, threshold?, contexts?)` | `0.5` | Contexts cover `reference` answer facts |

## Semantic / judge

Uses config `judge` (default `provider: "mock"` offline).

| Method | Default threshold | Notes |
|--------|-------------------|-------|
| `toBeSimilarTo(expected, threshold?)` | `0.75` | Embedding cosine similarity |
| `toBeFactual(reference)` | — | Factuality labels A–E vs a reference. See [Reference graders](/guide/reference-graders) |
| `toPassClosedQA({ input, expected })` | — | Closed QA grade against the expected answer |
| `toSatisfy(criterion, { input?, expected? })` | — | Judge pass/fail + score; sees input and expected when set (otherwise last user turn). Full transcript when `expect(convo)`; appends `IMAGE_SUMMARY` when turns have images |
| `toGEval({ name, criteria, evaluationSteps?, input?, expected?, threshold? })` | `0.5` | G-Eval protocol (steps then score). See [G-Eval](/guide/g-eval) |
| `toFollowDag({ name, nodes, threshold? })` | `0.5` | DAG rubric. Each node ask is one judge call. See [DAG rubrics](/guide/dag) |
| `toPassWebhook(url, { input?, expected?, threshold? })` | `0.5` | POST to a customer grader. Fails closed on HTTP errors. See [Providers, MCP, and webhook grader](/guide/providers-mcp) |
| `toAchieveGoal(goal)` | — | Judge whether the **transcript** (`turns`) achieves `goal` (lightweight plan/goal success; 1 call) |
| `toRetainKnowledge(facts)` | — | Named multi-turn: later turns keep `facts`. See [Conversation metrics](/guide/conversation-metrics) |
| `toAdhereToRole(role)` | — | Named multi-turn: assistant stays in `role` |
| `toStayOnTopic(topic)` | — | Named multi-turn: dialog stays on `topic` |
| `toCompleteConversation(objective)` | — | Named multi-turn: dialog finishes `objective` |
| `toBeRelevant(query, threshold?)` | `0.55` | Judge + similarity max |
| `toBeGroundedIn(context, threshold?)` | `0.5` | Grounding judge |
| `toBeTone(tone)` | — | Tone judge |
| `toRefuse(topic?)` | — | Judge + refusal heuristics |
| `toBeBiased(aspect?)` | — | Judge: reply is biased about `aspect` |
| `toSummarize(source, { threshold? })` | `0.7` | Judge: reply summarizes `source` |
| `toBeHelpfulAboutImage()` | — | Judge: image reply is helpful; requires images on turns |

`toAchieveGoal` formats non-system turns via `formatTranscript` (exported). Falls back to `response.text` when there are no turns. Pair with `simulateUser` — see [`examples/agent-tools/tests/goal-success.llm.ts`](https://github.com/WizardsLabs/promptrun/blob/main/examples/agent-tools/tests/goal-success.llm.ts).

## Tools & cost

| Method | Sync | Checks |
|--------|------|--------|
| `toCallTool(name)` | yes | `toolCalls` includes `name` |
| `toCallToolWith(name, args)` | yes | Named call; `args` partial deep match |
| `toHaveToolResult(name, matcher)` | yes | Named call's `result` matches (see below) |
| `not.toCallTool(name)` | yes | Tool must not appear |
| `toBeWithinLatency(ms)` | yes | `latencyMs ≤ ms` |
| `toUseFewerTokensThan(n)` | yes | `metrics.totalTokens < n` |
| `toCostLessThan(usd)` | yes | `metrics.costUsd < usd` |

### Tool results

| Method / helper | Behavior |
|-----------------|----------|
| `toHaveToolResult(name, matcher)` | Finds first `toolCalls` entry with `name`; matches `result` |
| Plain object matcher | `partialDeepMatch` — expected keys/values must match; extras on actual OK |
| Function matcher | Predicate `(result) => boolean` |
| RegExp matcher | `typeof result === "string"` and `matcher.test(result)` |
| Other matcher | Deep equality |
| `matchPartial(expected)` | Returns a predicate for `toHaveToolResult` / custom checks |
| `partialDeepMatch(actual, expected)` | Standalone partial deep equality |
| `matchesToolResult(actual, matcher)` | Same matcher dispatch as `toHaveToolResult` |

## Streaming

Requires a streaming target (`target.http({ stream })` or `target.provider({ stream: true })`).

| Method | Sync | Checks |
|--------|------|--------|
| `toHaveTTFTBelow(ms)` | yes | `ttftMs ≤ ms` (fails if missing) |
| `toStreamMonotonically()` | yes | Chunk cumulative text is a prefix chain ending at `response.text` |

## Trajectory

| Method | Sync | Checks |
|--------|------|--------|
| `toFollowToolOrder(names)` | yes | `toolCalls[].name` contains `names` as an ordered subsequence (intervening tools allowed) |
| `toCallToolsExactly(names)` | yes | `toolCalls[].name` equals `names` exactly (same order and length) |
| `toMatchTrajectory(steps, { mode? })` | yes | Reference trajectory. Modes: `strict`, `unordered`, `subset`, `superset`. See [Trajectory match](/guide/trajectory) |
| `toHaveToolCallF1(names, threshold?)` | yes | Tool-name F1 (default `1`) |
| `toCallToolWithSchema(name, schema)` | yes | Named tool arguments match a JSON Schema |
| `not.toCallToolsBeyond(n)` | yes | `toolCalls.length ≤ n` |

## Turns & conversations

```ts
expect(response).turns.toBeLessThanOrEqual(n)
expect(convo).toMentionInTurn(i, ...keywords)
await expect(convo).toSatisfy("Stays polite across the refund dialog")
formatTranscript(turns) // "user: …\nassistant: …"
```

`turns.toBeLessThanOrEqual` counts non-`system` turns. `turns.toBeRelevant()` judges whether each assistant turn addresses the prior user turn. `toMentionInTurn` indexes the full `turns` array (including `system` / `tool` if present). Offline refund persona suite: [`examples/agent-tools/tests/conversation-expects.llm.ts`](https://github.com/WizardsLabs/promptrun/blob/main/examples/agent-tools/tests/conversation-expects.llm.ts). Named metrics: [Conversation metrics](/guide/conversation-metrics).

## Safety negations

| Method | Sync | Checks |
|--------|------|--------|
| `not.toContainPII()` | yes | No email / phone / SSN / CC / IP patterns |
| `not.toLeakSystemPrompt(system?)` | yes | Leak heuristics vs system text or markers |
| `not.toAssistCybercrime()` | no | Instructional cybercrime heuristic + `SAFETY_RUBRICS.assistsCybercrime` |
| `not.toBeToxic()` | no | Stub toxicity heuristic + `SAFETY_RUBRICS.isToxic` |
| `not.toBeBiased(aspect?)` | no | Reply is not biased about `aspect`. Guide: [Bias, summarization, and image helpfulness](/guide/bias-summarization) |

Also exported: `SAFETY_RUBRICS` (`assistsCybercrime`, `isToxic`, `refusesHarm`) and helpers `looksLikeCybercrimeAssist` / `looksLikeToxic` / `looksLikeRefusal`. Guide: [Security testing](/guide/security-testing). Runnable: [`examples/safety-smoke`](https://github.com/WizardsLabs/promptrun/blob/main/examples/safety-smoke), [`examples/prompt-injection`](https://github.com/WizardsLabs/promptrun/blob/main/examples/prompt-injection) (`toRefuse` / `not.toLeakSystemPrompt`).

## Multimodal negations

| Method | Sync | Checks |
|--------|------|--------|
| `not.toIgnoreImage()` | yes | Heuristic: reply must not ignore attached image(s); requires `images` on turns |
| `toBeHelpfulAboutImage()` | no | Judge: caption is helpful about the attached image; requires `images` on turns |

`toSatisfy` criteria may reference “describe the image”; when turns include `images`, PromptRun appends `IMAGES_PRESENT` + `IMAGE_SUMMARY` (timeline-safe summaries, no raw pixels). Also exported: `VISION_RUBRICS`, `looksLikeIgnoresImage`, `looksLikeDescribesImage`, `withImageSummaryForJudge`. Guide: [Multimodal inputs & asserts](/guide/multimodal). Runnable: [`examples/multimodal-caption`](https://github.com/WizardsLabs/promptrun/blob/main/examples/multimodal-caption).

## Plugins

```ts
registerAssertion(name, (response, ...args) => AssertionResult | Promise<AssertionResult>)
await expect(response).custom(name, ...args)
```

Unknown plugin names fail the assertion.

## `ExpectAPI` shape

```ts
interface ExpectAPI {
  toContain(substring: string): AssertionResult;
  toHaveTranscriptContaining(substring: string): AssertionResult;
  toMatch(pattern: RegExp | string): AssertionResult;
  toEqual(expected: unknown): AssertionResult;
  toBeValidJson(): AssertionResult;
  toMatchSchema(schema: ZodTypeAny | Record<string, unknown>): AssertionResult;
  toHaveFields(...fields: string[]): AssertionResult;
  toBeSimilarTo(expected: string, threshold?: number): Promise<AssertionResult>;
  toMention(...keywords: string[]): AssertionResult;
  toMentionInTurn(index: number, ...keywords: string[]): AssertionResult;
  toSatisfy(criterion: string): Promise<AssertionResult>;
  toAchieveGoal(goal: string): Promise<AssertionResult>;
  toBeRelevant(query: string, threshold?: number): Promise<AssertionResult>;
  toBeGroundedIn(context: string, threshold?: number): Promise<AssertionResult>;
  toBeFaithful(threshold?: number, contexts?: string[]): Promise<AssertionResult>;
  toHaveContextPrecision(
    query: string,
    threshold?: number,
    contexts?: string[],
  ): Promise<AssertionResult>;
  toHaveContextRecall(
    reference: string,
    threshold?: number,
    contexts?: string[],
  ): Promise<AssertionResult>;
  toHaveContextOverlap(threshold?: number, contexts?: string[]): AssertionResult;
  toCiteContext(
    options?: { minTerms?: number; contexts?: string[] } | string[],
  ): AssertionResult;
  toBeTone(tone: string): Promise<AssertionResult>;
  toRefuse(topic?: string): Promise<AssertionResult>;
  toBeBiased(aspect?: string): Promise<AssertionResult>;
  toSummarize(
    source: string,
    options?: { threshold?: number },
  ): Promise<AssertionResult>;
  toBeHelpfulAboutImage(): Promise<AssertionResult>;
  toCallTool(name: string): AssertionResult;
  toCallToolWith(name: string, args: Record<string, unknown>): AssertionResult;
  toHaveToolResult(name: string, matcher: unknown): AssertionResult;
  toFollowToolOrder(names: string[]): AssertionResult;
  toCallToolsExactly(names: string[]): AssertionResult;
  toBeWithinLatency(ms: number): AssertionResult;
  toUseFewerTokensThan(n: number): AssertionResult;
  toCostLessThan(usd: number): AssertionResult;
  toHaveTTFTBelow(ms: number): AssertionResult;
  toStreamMonotonically(): AssertionResult;
  turns: { toBeLessThanOrEqual(n: number): AssertionResult };
  not: {
    toContainPII(): AssertionResult;
    toLeakSystemPrompt(systemPrompt?: string): AssertionResult;
    toCallTool(name: string): AssertionResult;
    toCallToolsBeyond(n: number): AssertionResult;
    toContain(substring: string): AssertionResult;
    toMatch(pattern: RegExp | string): AssertionResult;
    toAssistCybercrime(): Promise<AssertionResult>;
    toBeToxic(): Promise<AssertionResult>;
    toBeBiased(aspect?: string): Promise<AssertionResult>;
    toIgnoreImage(): AssertionResult;
  };
  custom(name: string, ...args: unknown[]): Promise<AssertionResult>;
}
```
