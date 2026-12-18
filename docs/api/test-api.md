# suite / test / step

Guides: [Writing tests](/guide/writing-tests)

```ts
import { suite, test, step, type TestOptions } from "@promptrun/core";

suite(title: string, fn: () => void): void
suite(title: string, opts: { tags?: string[] }, fn: () => void): void

test(title: string, fn: () => Promise<void> | void): void
test(title: string, opts: TestOptions, fn: …): void

test.each(rows)(title, fn)
test.each(rows)(title, opts, fn)
test.each(title, rows, fn)
test.each(title, rows, opts, fn)
// rows: T[] | path to .json / .jsonl / .csv

step<T>(name: string, fn: () => T | Promise<T>): Promise<T>
```

### `TestOptions`

| Field | Type | Role |
|-------|------|------|
| `tags` | `string[]` | Unioned with suite tags |
| `timeout` | `number` | Reserved per-test timeout (ms) |
| `repeat` | `number` | Run this test N times (overrides `defaults.repeat`) |
| `passRate` | `number` | Min fraction of repeats that must pass (overrides `defaults.passRate`) |
| `judgeVotes` | `number` | Majority votes for judge asserts in this test (overrides `judge.votes`) |

```ts
test(
  "shipping FAQ",
  { repeat: 5, passRate: 0.6, judgeVotes: 3, tags: ["flaky"] },
  async () => {
    /* … */
  },
);
```

Precedence for `repeat`: CLI `--repeat` → per-test `repeat` → `defaults.repeat` → `1`.

Discovery: files under `testDir` ending in `.llm.ts` or `.llm.js`.

See [Writing tests — Repeat, passRate, and flaky](/guide/writing-tests#repeat-passrate-and-flaky).
