# Writing tests

PromptRun discovers files ending in `.llm.ts` or `.llm.js` under `testDir` (default `tests/`). Skip `node_modules`, `dist`, and `.promptrun`.

## suite / test / step

```ts
import { suite, test, step, expect, target } from "@promptrun/core";

const bot = target.fn({
  name: "echo",
  handler: (prompt) => `You said: ${prompt}`,
});

suite("Echo", () => {
  test("mirrors the prompt", async () => {
    const response = await step("ask", () => bot.ask("hello"));
    expect(response).toContain("hello");
  });
});
```

| API | Role |
|-----|------|
| `suite(title, fn)` | Groups tests; body is sync and registers children |
| `suite(title, { tags }, fn)` | Suite-level tags inherited by tests |
| `test(title, fn)` | Async test body |
| `test(title, { tags, timeout }, fn)` | Per-test tags / options |
| `step(name, fn)` | Named timeline event wrapping work |

## Tags

Suite tags and test tags are **unioned**. Filter at run time:

```bash
promptrun run --tag smoke
promptrun run --tag smoke regression
```

Or set defaults in config:

```ts
export default defineConfig({
  defaults: { tags: ["smoke"] },
});
```

```ts
suite("Checkout", { tags: ["e2e"] }, () => {
  test("happy path", { tags: ["smoke"] }, async () => {
    // tags: ["e2e", "smoke"]
  });
});
```

## Parametrized tests: `test.each`

Three styles — all create one test per row with title `` `${title} [${index}]` ``:

### Inline rows (Vitest-style binder)

```ts
test.each([
  { prompt: "Can I return this?", keyword: "refund" },
  { prompt: "Where is my package?", keyword: "ship" },
])("inline cases", async (row) => {
  const response = await support.ask(row.prompt);
  expect(response).toMention(row.keyword);
});
```

### Direct form

```ts
test.each(
  "inline cases",
  [
    { prompt: "Can I return this?", keyword: "refund" },
  ],
  async (row) => {
    const response = await support.ask(row.prompt);
    expect(response).toMention(row.keyword);
  },
);
```

### From CSV / JSON / JSONL

Pass a file path instead of an array:

| Extension | Format |
|-----------|--------|
| `.json` | JSON array of objects |
| `.jsonl` | One JSON object per line |
| other (e.g. `.csv`) | Header row → object rows |

```ts
import { join } from "node:path";

test.each(join(__dirname, "cases.json"))("from json", async (row) => {
  const response = await support.ask(row.prompt);
  expect(response).toMention(row.keyword);
});

test.each(join(__dirname, "cases.csv"))("from csv", async (row) => {
  const response = await support.ask(row.prompt);
  expect(response).toMention(row.keyword);
});
```

## Repeat, passRate, and flaky

Configured under `defaults` (and CLI `--repeat`):

```ts
export default defineConfig({
  defaults: {
    repeat: 5,      // run each matching test 5 times
    passRate: 0.8,  // need ≥ 80% of repeats to pass
  },
});
```

```bash
promptrun run --repeat 5
```

Aggregation rules:

| Condition | Status |
|-----------|--------|
| `rate >= passRate` and `rate < 1` and `repeats > 1` | **`flaky`** |
| `rate >= passRate` | **`passed`** |
| otherwise | **`failed`** / **`error`** |

`flaky` still exits **0** from the CLI — useful for soft gates while you stabilize prompts. Raise `passRate` toward `1` for stricter CI.

The visual runner shows a **repetitions** panel when a case has two or more repeats.

## Soft tips for QA authors

- Prefer `toMention` / schema checks for policy keywords; reserve `toSatisfy` for tone and soft quality.
- Wrap multi-step flows in `step(...)` so the timeline stays readable.
- Use `test.each` + CSV for large prompt matrices owned by product/QA.
- Start with `judge.provider: "mock"` locally; switch to OpenAI/Anthropic/Ollama when you need a live judge.
