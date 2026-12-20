# Data-driven tests from JSONL

`tests/faq.llm.ts` runs one test per row of [`dataset/faq.jsonl`](./dataset/faq.jsonl).
`test.each` takes the JSONL path directly, so the dataset file is the source
of truth: add a row and you get a test.

```bash
pnpm --filter dataset-jsonl test
```

The target is an offline stub that answers from each row's `context`. Replace
it with your real RAG or app target. See
[Data-driven tests](../../docs/guide/dataset-generator.md).
