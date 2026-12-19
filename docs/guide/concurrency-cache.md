# Concurrency and cache

The runner is sequential by default. Raise `concurrency` to run several tests in one suite at the same time, and turn on the request cache so an identical judge or target call is not billed again.

```ts
import { defineConfig } from "@wizardslabs/promptrun";

export default defineConfig({
  concurrency: 4,
  cache: { dir: ".promptrun/cache", judge: true, target: true },
});
```

```bash
promptrun run --concurrency 4 --cache
```

## Concurrency

`--concurrency` overrides `config.concurrency`. The default stays `1`, so existing suites keep their previous order. Tests in different suites still run one suite after another. Each test keeps its own assertion list.

`budget.maxCostUsd` is checked before a test starts. Tests already running can finish after the budget is crossed.

## Cache

The cache is off unless `config.cache` is set or you pass `--cache`. Keys include the provider, model, and prompt (or the judge criterion and response). A hit returns the stored result and records judge cost `0` for that call.

| Flag | Effect |
|------|--------|
| `cache.judge` | Cache `toSatisfy` and G-Eval results. Default true when the cache is on |
| `cache.target` | Cache `target.provider` and `target.http` responses. Default true when the cache is on |

Leave the cache off when you want a fresh determinism check. Turn it on when a repeated prompt should reuse the earlier response. `--save-recordings` is still the fixture path for record and replay. The cache does not replace those recordings.

## Runnable example

[`examples/concurrency-cache`](https://github.com/WizardsLabs/promptrun/tree/main/examples/concurrency-cache) runs the suite with the cache off, then twice with `--cache`, and checks that the second cached run reuses the stored entries.

```bash
pnpm --filter concurrency-cache test
```
