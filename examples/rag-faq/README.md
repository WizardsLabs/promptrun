# rag-faq example

Offline RAG suite: a stub keyword retriever attaches `contexts` / `retrieved` on each `TargetResponse`, then deterministic asserts check citation and context overlap (no live LLM or vector DB).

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

See [RAG testing](../../docs/guide/rag.md) in the docs.
