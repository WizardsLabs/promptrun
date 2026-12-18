# suite / test / step

Guides: [Writing tests](/guide/writing-tests)

Discovery loads every file under `testDir` ending in `.llm.ts` or `.llm.js` (skips `node_modules`, `dist`, `.promptrun`).

```ts
import { suite, test, step } from "@promptrun/core";
```

## `suite`

```ts
suite(title: string, fn: () => void): void
suite(title: string, opts: { tags?: string[] }, fn: () => void): void
```

Registers a suite. The body is **synchronous** and only registers nested `test` / `test.each` calls. Suite tags are inherited by every child test (unioned with per-test tags).

```ts
suite("Support: returns", { tags: ["smoke"] }, () => {
  test("explains refunds", async () => { /* … */ });
});
```

## `test`

```ts
test(title: string, fn: () => void | Promise<void>): void
test(title: string, opts: { tags?: string[]; timeout?: number }, fn: …): void
```

| Option | Meaning |
|--------|---------|
| `tags` | Extra tags for `--tag` filtering |
| `timeout` | Per-test timeout (ms); otherwise `defaults.timeoutMs` |

```ts
test("greeting", { tags: ["smoke"], timeout: 10_000 }, async () => {
  const response = await bot.ask("hello");
  expect(response).toMention("support");
});
```

## `test.each`

Creates one test per row. Titles become `` `${title} [${index}]` ``.

```ts
// Vitest-style binder
test.each(rows)(title, fn)
test.each(rows)(title, opts, fn)

// Direct form
test.each(title, rows, fn)
test.each(title, rows, opts, fn)
```

`rows` is either `T[]` or a filesystem path to `.json` (array), `.jsonl`, or `.csv` (header row → object keys).

```ts
test.each([
  { prompt: "Can I get a refund?", keyword: "refund" },
  { prompt: "Can I return this?", keyword: "refund" },
])("inline cases", async (row) => {
  const response = await support.ask(row.prompt);
  expect(response).toMention(row.keyword);
});

test.each("from json", "./cases.json", async (row) => {
  /* … */
});
```

## `step`

```ts
step<T>(name: string, fn: () => T | Promise<T>): Promise<T>
```

Runs `fn` and emits a `step` timeline event with `name`. Useful for naming ask/assert phases in the visual runner.

```ts
const response = await step("ask greeting", () => support.ask("hello"));
```

## Repeat / flaky

Per-run `repeat` and `passRate` come from `defineConfig({ defaults })` and CLI `--repeat` / `--pass-rate`. A test whose pass rate across repeats is below the threshold is marked `flaky` (or `failed` when the rate is zero). See [Writing tests](/guide/writing-tests#repeat-passrate-and-flaky).

Example: [`examples/support-bot/tests/parametrized.llm.ts`](https://github.com/WizardsLabs/promptrun/blob/main/examples/support-bot/tests/parametrized.llm.ts).
