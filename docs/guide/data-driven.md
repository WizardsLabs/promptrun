# Data-driven tests

Keep test cases in a JSONL, JSON, or CSV file and run one test per row with `test.each`. The file stays the source of truth: add a row and you get a test, with no generated code to keep in sync.

```jsonl
{"id":"refund","question":"Can I get a refund for an unused item?","context":"Refunds are available within thirty days...","expect":"refund"}
{"id":"shipping","question":"How long does standard shipping take?","context":"Standard shipping takes three business days...","expect":"shipping"}
```

```ts
import { suite, test, expect, target } from "@wizardslabs/promptrun";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type Row = { question: string; context: string | string[]; expect?: string };

const DATASET = join(dirname(fileURLToPath(import.meta.url)), "../dataset/faq.jsonl");

const rag = target.http({
  url: "http://localhost:3000/api/ask",
  input: (question) => ({ question }),
  output: (res) => ({ text: res.answer, contexts: res.sources }),
});

suite("FAQ dataset", () => {
  test.each(DATASET)("answers from the knowledge base", async (row: Row) => {
    const response = await rag.ask(row.question);
    expect(response).toHaveContextOverlap(0.15);
    expect(response).toCiteContext({ minTerms: 1 });
    if (row.expect) expect(response).toMention(row.expect);
  });
});
```

`test.each` accepts an array or a path to `.json` (array), `.jsonl`, or `.csv` (header row → keys). See the [`test.each` reference](/api/test-api#test-each).

Runnable offline example: [`examples/dataset-jsonl`](https://github.com/WizardsLabs/promptrun/tree/main/examples/dataset-jsonl). Its target is a stub that answers from each row's context, so it runs without a model.

Write and review rows by hand, or export them from your own tooling. Rows written by a model need a human pass before they gate a release.

`promptrun generate-tests`, which turned JSONL into a generated `.llm.ts` file, is deprecated since 1.2.0 and removed in 2.0.0.
