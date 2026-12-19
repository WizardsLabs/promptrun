# DAG rubrics

A DAG rubric is a deterministic alternative to a free-text criterion. Judgement nodes branch. Terminal nodes own the score.

Runnable offline example: [`examples/dag-rubric`](https://github.com/WizardsLabs/promptrun/tree/main/examples/dag-rubric).

```ts
await expect(response).toFollowDag({
  name: "Refund policy",
  nodes: [
    {
      id: "eligible",
      ask: "Did the assistant apply the 30-day rule?",
      yes: "tone",
      no: { score: 0 },
    },
    {
      id: "tone",
      ask: "Was the reply professional?",
      yes: { score: 1 },
      no: { score: 0.4 },
    },
  ],
});
```

Each `ask` is one judge call. A yes or no answer follows that branch. The assertion stores the path (`id`, answer, rationale) and the terminal score. Default pass threshold is `0.5`.

The mock judge answers yes when the response covers the question, so CI stays offline. A live provider fails the assertion if a judge call fails.

Use a DAG when the policy is a gate: if the refund rule was not applied, stop; otherwise grade tone.
