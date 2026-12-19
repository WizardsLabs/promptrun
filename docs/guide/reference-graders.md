# Reference graders

Graders that compare an answer with a reference, including the OpenAI Evals names teams already used: factuality and closed QA.

Runnable offline example: [`examples/reference-graders`](https://github.com/WizardsLabs/promptrun/tree/main/examples/reference-graders).

```ts
expect(response).toEqualIgnoringCase("Refund approved");
expect(response).toStartWith("Refund");
expect(response).toHaveRougeL("Refunds within 30 days.", 0.7);
expect(response).toHaveLevenshteinAtMost("30 days", 4);
await expect(response).toBeFactual(
  "Refunds are available within 30 days with a receipt.",
);
await expect(response).toPassClosedQA({
  input: "What is the refund window?",
  expected: "30 days with a receipt",
});
```

## Factuality labels

`toBeFactual(reference)` stores the label and rationale on the assertion:

| Label | Meaning | Result |
|-------|---------|--------|
| `A` | Answer is a subset of the reference and consistent | pass |
| `B` | Answer is a superset of the reference and consistent | pass |
| `C` | Same details as the reference | pass |
| `D` | Disagreement with the reference | fail |
| `E` | Differences that do not matter for factuality | pass |

The mock judge assigns a label from token overlap and contradiction cues. A live judge returns the label. A failed live call fails the assertion (`failOnFallback`, default true).

## Closed QA

`toPassClosedQA({ input, expected })` asks whether the answer is correct for the question, given the expected answer. Mock scoring checks that the answer covers the expected facts.

## Deterministic scores

- `toHaveRougeL(reference, threshold?)` — ROUGE-L F1, default threshold `0.7`
- `toHaveLevenshteinAtMost(reference, maxDistance)` — edit distance
- `toEqualIgnoringCase` / `toStartWith` — string checks

`toBeSimilarTo` remains the embedding similarity check.
