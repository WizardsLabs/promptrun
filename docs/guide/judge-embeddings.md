# Judge & embeddings

Semantic assertions (`toSatisfy`, `toAchieveGoal`, `toBeTone`, `toRefuse`, `not.toAssistCybercrime`, `not.toBeToxic`, …) call a **judge**. Similarity assertions (`toBeSimilarTo`, parts of `toBeRelevant`) call **embeddings**. Both degrade gracefully to deterministic mocks so CI can stay offline. Safety helpers prefer heuristics before the judge — see [Security testing](./security-testing). `toAchieveGoal` judges the conversation transcript (not only the final reply). When turns include images, `toSatisfy` appends an `IMAGE_SUMMARY` block; the mock judge understands “describe the image” style criteria offline — see [Multimodal inputs & asserts](./multimodal).

## Judge config

In `promptrun.config.ts`:

```ts
import { defineConfig } from "@wizardslabs/promptrun";

export default defineConfig({
  judge: {
    provider: "mock", // "openai" | "anthropic" | "ollama" | "mock"
    model: undefined,
    apiKey: undefined,
    baseUrl: undefined,
    votes: 1,
    temperature: undefined,
  },
});
```

### Provider resolution

1. If `judge.provider` is set to a non-mock value → use it.
2. Else if `apiKey` / `OPENAI_API_KEY` → OpenAI.
3. Else if `ANTHROPIC_API_KEY` → Anthropic.
4. Else if `OLLAMA_HOST` / `OLLAMA_BASE_URL` → Ollama.
5. Else → **mock**.

`votes > 1` runs majority voting and may attach `judgeVotes: boolean[]` to the assertion.

Override per test with `test(title, { judgeVotes: n }, fn)` — that value replaces `judge.votes` for every judge assertion inside the test body.

## Providers

No provider **npm** packages are required. PromptRun calls provider HTTP APIs with native `fetch`. Install `openai` / `@anthropic-ai/sdk` only if *your* application code imports them — they are not peers of `promptrun`.

| Provider | Default model | Notes |
|----------|---------------|-------|
| `mock` | — | Deterministic hash + token overlap; always available |
| `openai` | `gpt-4o-mini` | Needs `OPENAI_API_KEY`; falls back to mock on errors |
| `anthropic` | `claude-3-5-haiku-latest` | Needs `ANTHROPIC_API_KEY`; falls back to mock |
| `ollama` | `llama3.2` | Default base `http://127.0.0.1:11434`; falls back if down |

### OpenAI

```ts
export default defineConfig({
  judge: {
    provider: "openai",
    model: "gpt-4o-mini",
    // apiKey defaults to OPENAI_API_KEY
  },
});
```

### Anthropic

```ts
export default defineConfig({
  judge: {
    provider: "anthropic",
    model: "claude-3-5-haiku-latest",
    // apiKey defaults to ANTHROPIC_API_KEY
  },
});
```

### Ollama (local)

```ts
export default defineConfig({
  judge: {
    provider: "ollama",
    model: "llama3.2",
    baseUrl: "http://127.0.0.1:11434",
  },
});
```

### Mock fallback

The mock judge scores criterion token overlap against the response (with light noise and soft boosts for tone/relevance). Pass threshold is `0.5`. Use it for:

- Local development without keys
- Deterministic CI
- Smoke suites that only need soft “looks ok” checks

For release gates on tone or policy, prefer a live provider and higher `votes`.

## Programmatic judge helpers

```ts
import { judge, mockJudgeScore, mockJudgePass } from "@wizardslabs/promptrun";

const result = await judge({
  response: "You can return items within 30 days.",
  criterion: "Explains the return window",
  config: { provider: "mock" },
});
```

## Embeddings

```ts
import { embed, similarity, mockEmbed } from "@wizardslabs/promptrun";

const vec = await embed("refund policy");
const score = await similarity(
  "You may return items within 30 days.",
  "Returns are accepted for 30 days.",
);
```

| Detail | Value |
|--------|-------|
| Default model | `text-embedding-3-small` |
| Auth | `OPENAI_API_KEY` (optional overrides via options) |
| Offline | `mockEmbed` — 64-dim deterministic vectors |
| Failure mode | Missing key or HTTP error → mock |

`toBeSimilarTo(expected, threshold = 0.75)` uses cosine similarity of embeddings.

## Cost awareness

Live judges add `judgeCostUsd` to metrics (kept separate from app `costUsd`). Markdown/HTML reporters and the visual runner metrics panel show **App**, **Judge**, and **Total**. Cap spend with:

```ts
export default defineConfig({
  budget: { maxCostUsd: 0.5 }, // app + judge
});
```

When the budget is exceeded, remaining tests are skipped.

### Named RAG judges (faithfulness / precision / recall)

`toBeFaithful`, `toHaveContextPrecision`, and `toHaveContextRecall` each cost **one** judge completion (plus a multiplier if `votes > 1`). Prefer them over ad-hoc `toSatisfy` rubrics when you want Ragas-style names without Ragas' multi-call statement loops. Keep PR CI on `provider: "mock"` ($0); see [RAG testing](./rag) for the full cost callout and offline example.
