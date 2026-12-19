# G-Eval

PromptRun’s default judge is a **criterion scorer**: one completion, JSON `{score, passed, rationale}`. **G-Eval** is the protocol used by DeepEval and Promptfoo: evaluation steps, then a scored judgment of the actual output against the criteria.

Use G-Eval when a bake-off or a policy rubric needs named steps and a threshold. Keep `toSatisfy` for a single free-text criterion.

Runnable offline example: [`examples/g-eval`](https://github.com/WizardsLabs/promptrun/tree/main/examples/g-eval).

## Assertion

```ts
await expect(response).toGEval({
  name: "Correctness",
  criteria: "The answer is factually consistent with the expected output.",
  evaluationSteps: [
    "Check whether any fact contradicts the expected output",
    "Penalize omitted required detail",
  ],
  input: "Can I return this?",
  expected: "Refunds within 30 days with a receipt.",
  threshold: 0.7,
});

await expect(convo).toGEval({
  name: "Professionalism",
  criteria: "Every assistant turn stays professional.",
});
```

| Field | Meaning |
|-------|---------|
| `name` | Metric name stored on the assertion |
| `criteria` | What a good answer must satisfy |
| `evaluationSteps` | Steps the judge follows. Omit them to let a **live** judge generate steps (one extra call) |
| `input` | User question. When omitted, PromptRun uses the last user turn |
| `expected` | Reference answer, when you have one |
| `threshold` | Pass when `score >= threshold` (default `0.5`) |

`expect(convo)` scores the full `role: content` transcript.

## Cost

| Path | Judge calls |
|------|-------------|
| Mock (CI default) | 0 — deterministic score from criteria, steps, and expected overlap |
| Live, steps supplied | 1 scoring call |
| Live, steps omitted | 1 step-generation call + 1 scoring call |
| `votes > 1` | Does **not** multiply G-Eval; G-Eval is one protocol run per assertion |

Scores from a live model may arrive as `0–1` or as a `1–5` Likert value. PromptRun normalizes `1–5` to `0–1` with `(score - 1) / 4`.

## Mock path for CI

```ts
export default defineConfig({
  judge: { provider: "mock" },
});
```

The mock G-Eval score is deterministic. It rewards expected-token overlap and the same criterion overlap as the mock judge. Keep pull-request CI on `provider: "mock"` so the suite stays offline.

## Fail closed

When you select a live provider (`openai`, `anthropic`, or `ollama`), a missing key or HTTP error **fails the assertion**. The run does not go green on a mock fallback.

```ts
export default defineConfig({
  judge: {
    provider: "openai",
    model: "gpt-4o-mini",
    failOnFallback: true, // default for a live provider
  },
});
```

Set `failOnFallback: false` only when you intentionally want the old mock fallback.

## Criterion judge vs G-Eval

| | Criterion judge (`toSatisfy`, `judge()`) | G-Eval (`toGEval`) |
|--|--|--|
| Protocol | One completion | Steps, then score |
| Sees input / expected | Yes, when provided or inferred from the last user turn | Yes |
| Typical use | Soft rubric | Named metric with steps and a threshold |

See [Judge & embeddings](./judge-embeddings) for providers, votes, and embeddings.
