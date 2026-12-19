# concurrency-cache example

Runs two mock-provider tests with `--concurrency 2`. The first command leaves the request cache off. `--cache` then stores judge and target responses, and a second cached run reuses those files.

```bash
pnpm --filter concurrency-cache test
```

Docs: [Concurrency and cache](../../docs/guide/concurrency-cache.md). Record/replay (`--save-recordings`) remains the fixture path.
