# suite / test / step

Guides: [Writing tests](/guide/writing-tests)

```ts
import { suite, test, step } from "@promptrun/core";

suite(title: string, fn: () => void): void
suite(title: string, opts: { tags?: string[] }, fn: () => void): void

test(title: string, fn: () => Promise<void> | void): void
test(title: string, opts: { tags?: string[]; timeout?: number }, fn: …): void

test.each(rows)(title, fn)
test.each(rows)(title, opts, fn)
test.each(title, rows, fn)
test.each(title, rows, opts, fn)
// rows: T[] | path to .json / .jsonl / .csv

step<T>(name: string, fn: () => T | Promise<T>): Promise<T>
```

Discovery: files under `testDir` ending in `.llm.ts` or `.llm.js`.

Repeat / passRate / flaky: configured via `defaults` and CLI `--repeat` — see [Writing tests](/guide/writing-tests#repeat-passrate-and-flaky).
