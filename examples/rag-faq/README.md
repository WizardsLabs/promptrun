# rag-faq example

Offline RAG suite: a stub keyword retriever attaches `contexts` / `retrieved` on each `TargetResponse`, then:

1. **Deterministic** asserts — citation and context overlap (no LLM)
2. **Named judge metrics** — `toBeFaithful` / `toHaveContextPrecision` / `toHaveContextRecall` with `judge.provider: "mock"` (still offline; $0 judge cost)
3. **Claim-level mode** — `toBeFaithful({ mode: "claims" })`, `toBeRobustToNoise`, and `toHaveAnswerCorrectness`

```bash
# from repo root
pnpm install
pnpm build
pnpm --filter rag-faq test
```

Or:

```bash
cd examples/rag-faq
pnpm exec promptrun run
```

Config already sets `judge: { provider: "mock", votes: 1 }` so CI stays offline. For an optional live nightly, point `judge.provider` at `openai` / `anthropic` and set the matching API key — each named metric is **one** judge call (see [RAG testing](https://promptrunlanding.wizardslabs.com/docs#guide/rag) cost callout).
