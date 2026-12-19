# RAG testing

PromptRun treats retrieval as part of the **response**, not a separate cloud metric pack. Attach retrieved passages on `TargetResponse`, then assert with **deterministic** checks first; use named judge metrics only when you need semantic faithfulness / precision / recall.

## Attach contexts on the response

`TargetResponse` accepts optional RAG fields:

```ts
interface TargetResponse {
  text: string;
  contexts?: string[];                       // plain passages
  retrieved?: Array<{ id: string; text: string }>; // id + text
  // …
}
```

### Function target

```ts
const rag = target.fn({
  name: "rag-faq",
  handler: (prompt) => {
    const docs = retrieve(prompt); // your stub or real retriever
    return {
      text: answer(prompt, docs),
      contexts: docs.map((d) => d.text),
      retrieved: docs.map((d) => ({ id: d.id, text: d.text })),
    };
  },
});
```

### HTTP target

`output` (and `mockReply`) may return a string **or** `{ text, contexts?, retrieved? }`:

```ts
const rag = target.http({
  url: "http://localhost:3000/api/rag",
  input: (prompt) => ({ query: prompt }),
  output: (res) => ({
    text: res.answer as string,
    contexts: res.contexts as string[],
    retrieved: res.chunks as Array<{ id: string; text: string }>,
  }),
  mockReply: (prompt) => ({
    text: "Offline stub answer grounded in FAQ.",
    contexts: ["FAQ: Offline stub context for demos."],
  }),
});
```

`TestResult` may also carry optional `contexts` / `retrieved` (additive on schema `1.0.0`) when the runner records them.

## Deterministic RAG asserts

| Assertion | What it checks |
|-----------|----------------|
| `toHaveContextOverlap(threshold?, contexts?)` | Fraction of answer tokens that also appear in contexts (default threshold `0.15`) |
| `toCiteContext({ minTerms?, contexts? })` | Answer includes enough distinctive context terms, or a contiguous quote |
| `toBeGroundedIn(context, threshold?)` | **Judge** (async) — semantic grounding; pass explicit context string |

```ts
const response = await rag.ask("Can I get a refund?");

expect(response).toHaveContextOverlap(0.25);
expect(response).toCiteContext({ minTerms: 2 });

// Optional: override contexts instead of using response.contexts / retrieved
expect(response).toHaveContextOverlap(0.3, [policyDoc]);

// Judge-based (costs tokens unless judge.provider is "mock")
await expect(response).toBeGroundedIn(response.contexts!.join("\n"));
```

Both deterministic asserts **fail** if the response has no contexts and you did not pass an override list — that surfaces a missing retriever wiring early.

## Named judge RAG metrics

Ragas-style triad as **one judge call each** (not statement-level multi-call loops):

| Assertion | Inputs | What it checks | Judge calls |
|-----------|--------|----------------|-------------|
| `toBeFaithful(threshold?, contexts?)` | answer + contexts | Claims in the answer are supported by retrieved context | **1** |
| `toHaveContextPrecision(query, threshold?, contexts?)` | query + contexts | Retrieved passages are relevant to the query | **1** |
| `toHaveContextRecall(reference, threshold?, contexts?)` | reference + contexts | Contexts contain info needed for the reference answer | **1** |

Default threshold is `0.5`. Contexts come from `response.contexts` / `response.retrieved`, or an explicit override list. Missing contexts fail the assert (same as deterministic RAG checks).

```ts
const query = "Can I get a refund?";
const response = await rag.ask(query);

await expect(response).toBeFaithful(0.5);
await expect(response).toHaveContextPrecision(query, 0.5);
await expect(response).toHaveContextRecall(
  "Refunds are available within thirty days with a receipt.",
  0.5,
);
```

### Judge cost callout

| Mode | Cost |
|------|------|
| `judge.provider: "mock"` | **$0** — deterministic offline; use in PR CI |
| Live OpenAI / Anthropic / Ollama | Each named metric ≈ **1** completion; billed into `judgeCostUsd` (separate from app `costUsd`) |

Prefer deterministic asserts for PR smoke. Cap live spend with `budget.maxCostUsd`. `votes > 1` multiplies judge calls (majority vote) — keep `votes: 1` unless calibrating flaky judges.

Unlike Ragas defaults (claim decomposition + per-statement scoring), PromptRun keeps **one call per metric** so bake-offs stay cheaper and CI stays predictable.

### Claim-level mode

The one-call asserts stay the default. Opt in when you need to see which claim was unsupported:

```ts
await expect(response).toBeFaithful({ mode: "claims", threshold: 0.8 });
// assertion.score = supportedClaims / claims
// assertion.actual lists each claim and whether context supports it

await expect(response).toBeRobustToNoise({
  irrelevantContext: "The cafeteria serves soup on Tuesdays.",
  threshold: 0.7,
});
await expect(response).toHaveAnswerCorrectness(reference, { threshold: 0.7 });
```

Claims mode costs **one judge call per claim** on a live provider. The mock judge marks a claim supported when its content tokens appear in the retrieved context, so CI stays offline. `toBeRobustToNoise` checks that the answer stays tied to the relevant contexts when a distractor passage is supplied. `toHaveAnswerCorrectness` compares the answer with a reference (ROUGE-L on mock; judge on a live provider).

## Runnable example

See [`examples/rag-faq`](https://github.com/WizardsLabs/promptrun/tree/main/examples/rag-faq): keyword stub retriever, deterministic asserts, and **mock-judge** faithfulness / precision / recall suites (no live LLM).

```bash
pnpm --filter rag-faq test
```

Optional live nightly: set `OPENAI_API_KEY` (or Anthropic) and `judge.provider` in config; leave PR CI on mock.

### From a JSONL dataset

If you already have `{question, context}` rows, use [`promptrun generate-tests`](./dataset-generator.md) to emit a `.llm.ts` / `test.each` suite (see `examples/dataset-generator/`).
