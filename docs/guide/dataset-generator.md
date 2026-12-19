# Dataset generator

Turn a plain `{question, context}` **JSONL** file into a PromptRun `.llm.ts` suite — locally, with no hosted playground and **no** LangChain / LlamaIndex coupling.

Use this when product/QA already owns FAQ or RAG evaluation rows and you want a first-pass suite that CI can run offline.

When there is no golden set yet, generate the same JSONL from local documents:

```bash
promptrun generate-tests --from-docs ./kb --out dataset/faq.jsonl --count 20
promptrun generate-tests dataset/faq.jsonl -o tests/generated.llm.ts
```

The mock generator reads `.md` and `.txt` files, writes one row per passage, and sets `expect` from a distinctive term in that passage. Generated rows need human review before they are a release gate. No hosted synthesizer is involved.

## JSONL schema

One JSON object per line:

| Field | Required | Type | Notes |
|-------|----------|------|--------|
| `question` | yes | string | Prompt passed to `ask` |
| `context` | yes | `string` or `string[]` | Expected retrieval passage(s) |
| `expect` | no | string | Phrase the answer should mention |
| `id` | no | string | Stable title when `--style tests` |

```jsonl
{"question":"Can I get a refund?","context":"Refunds within 30 days with a receipt.","expect":"refund","id":"refund-1"}
{"question":"How long is shipping?","context":["Standard shipping takes 3 business days.","Express is overnight."]}
```

Blank lines are skipped. Invalid JSON or missing fields fail the command with a line number.

## CLI

```bash
promptrun generate-tests dataset/faq.jsonl -o tests/generated.llm.ts
promptrun generate-tests dataset/faq.jsonl -o tests/generated.llm.ts --force
promptrun generate-tests dataset/faq.jsonl -o tests/from-jsonl.llm.ts \
  --style jsonl --jsonl-path ../dataset/faq.jsonl --suite "FAQ from JSONL"
promptrun generate-tests --from-docs ./kb --out dataset/faq.jsonl --count 20
```

| Flag | Effect |
|------|--------|
| `-o, --output` | Output `.llm.ts` path (required unless `--from-docs`) |
| `--from-docs <dir>` | Read local `.md` / `.txt` and write `{question, context, expect}` JSONL |
| `--out <path>` | JSONL path used with `--from-docs` |
| `--count <n>` | Max document cases (default 20) |
| `--suite <name>` | Suite title (default `Generated dataset`) |
| `--style each` | Inline `test.each([...ROWS])` (**default**) |
| `--style tests` | One `test()` per row |
| `--style jsonl` | `test.each(path)` keeping JSONL as source of truth |
| `--target-name` | Name for the generated stub `target.fn` |
| `--jsonl-path` | Relative path embedded when `--style jsonl` |
| `--force` | Overwrite an existing output file |

The generated file includes an **offline stub target** that answers by echoing dataset context so deterministic RAG asserts (`toHaveContextOverlap`, `toCiteContext`) pass without a live LLM. Replace that stub with your real `target.http` / `target.fn` retriever when you wire the suite to the app.

## Programmatic API

From `promptrun/cli` (same logic as the CLI — still no framework SDK deps):

```ts
import {
  parseDatasetJsonl,
  generateLlmSuiteSource,
  generateTestsCommand,
  generateCasesFromDocs,
} from "@wizardslabs/promptrun/cli";

const rows = parseDatasetJsonl(rawJsonl);
const source = generateLlmSuiteSource(rows, {
  style: "each",
  suiteName: "FAQ dataset",
});

await generateTestsCommand({
  input: "dataset/faq.jsonl",
  output: "tests/generated.llm.ts",
  force: true,
});

const fromDocs = generateCasesFromDocs("./kb", 20);
```

## Runnable example

[`examples/dataset-generator`](https://github.com/WizardsLabs/promptrun/tree/main/examples/dataset-generator) ships:

1. `dataset/faq.jsonl` — source rows  
2. A regenerate script that calls `promptrun generate-tests`  
3. Committed `tests/generated.llm.ts` that CI runs offline  
4. `kb/` fixture documents for `--from-docs`  

```bash
pnpm --filter dataset-generator test
```

That script regenerates the suite, fails if the committed file drifts, then runs `promptrun run` with `judge.provider: "mock"`.

## What this is not

- Not a hosted LangSmith-style playground or experiment UI  
- Not an importer for LangChain / LlamaIndex dataset objects — export JSONL yourself  
- No telemetry: generation is local filesystem only  

See also [RAG testing](./rag.md) for attaching live retrieval contexts and named judge metrics.
