# packages/cli

Workspace source for the PromptRun CLI. The published command ships in `@wizardslabs/promptrun`:

```bash
npm install @wizardslabs/promptrun
npx promptrun init
npx promptrun run --tag smoke
```

```bash
promptrun init
promptrun run --tag smoke --repeat 3 --record
promptrun run --trace-file .promptrun/trace.json   # opt-in local file only
promptrun upload results.json                     # saved RunResult → PromptRun Cloud
promptrun open
```

`promptrun` depends on `zod`, `commander`, and `tsx`. It does not depend on Next.js or provider SDKs. See [Lean install](../../docs/guide/getting-started.md#lean-install--optional-packages).

`@promptrun/runner-ui` is **optional** and is not part of `npm install @wizardslabs/promptrun`. Without it, `promptrun run` still works; `promptrun open` starts the engine and attaches the UI when `packages/runner-ui` is available in this repository.

`promptrun init` copies packaged templates (`promptrun.config.ts` + smoke / rag / agent skeletons) that import from `"@wizardslabs/promptrun"`. Filter with `--tag smoke|rag|agent`.

`promptrun generate-tests` and `promptrun redteam` are deprecated since 1.2.0 and removed in 2.0.0; use `test.each` with a JSONL path ([data-driven tests](../../docs/guide/data-driven.md)) and the [red-team example](../../examples/redteam). `comment-pr` is internal to the PR comment GitHub Action and hidden from `--help`.

`promptrun upload` POSTs a saved RunResult JSON to PromptRun Cloud (same contract as `run --record`). Prefer it over curl. Offline mock: [`examples/cloud-upload`](../../examples/cloud-upload). Guide: [Cloud upload](../../docs/guide/cloud-upload.md).

`promptrun open` starts the engine API on port **4318** and the visual runner on **4317** (when `@promptrun/runner-ui` is available). It prints the UI health deep-link (`/api/health`) and opens the browser once ready. **Watch mode** (default) reloads the suite catalog when `*.llm.ts` files change and emits `suites:reload` over SSE; pass `--no-watch` to disable.

| Flag | Meaning |
|------|---------|
| `--trace-file` | Opt-in local PromptRun / OTLP-ish JSON (no network, no global TracerProvider) |
| `--trace-format` | `promptrun` (default) or `otlp-json` |
| `--no-ui` | Engine only |
| `--no-browser` | Do not open a browser |
| `--port` / `--ui-port` | Override defaults |
