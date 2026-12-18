# RAG testing

PromptRun treats retrieval as part of the **response**, not a separate cloud metric pack. Attach retrieved passages on `TargetResponse`, then assert with **deterministic** checks first; use a judge only when you need semantic faithfulness.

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

## Runnable example

See [`examples/rag-faq`](https://github.com/WizardsLabs/promptrun/tree/main/examples/rag-faq): keyword stub retriever, offline suite, no live embeddings.

```bash
pnpm --filter rag-faq test
```

Judge-named metrics (`toBeFaithful`, context precision/recall) are a follow-on; keep CI on the deterministic path above.
