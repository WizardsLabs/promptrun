# dataset-generator example

C4 — offline dataset → suite hook.

1. **Source:** `dataset/faq.jsonl` (`{question, context}` rows)  
2. **Generator:** `promptrun generate-tests`  
3. **Suite:** `tests/generated.llm.ts` (committed; CI regenerates and diffs)

```bash
# from repo root
pnpm install
pnpm build
pnpm --filter dataset-generator test
```

Regenerate only:

```bash
pnpm --filter dataset-generator generate
```

The generated stub target echoes dataset context so `toHaveContextOverlap` / `toCiteContext` pass without a live LLM. Replace it with your RAG target when integrating. Docs: [Dataset generator](../../docs/guide/dataset-generator.md).
