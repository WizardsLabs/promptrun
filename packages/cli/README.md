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
promptrun upload results.json                     # saved RunResult → cloud (or mock)
promptrun generate-tests dataset/faq.jsonl -o tests/generated.llm.ts
promptrun generate-tests --from-docs ./kb --out dataset/faq.jsonl --count 20
promptrun comment-pr --results .promptrun/results --dry-run
promptrun open
```

`promptrun` depends on `zod`, `commander`, and `tsx`. It does not depend on Next.js or provider SDKs. See [Lean install](https://promptrunlanding.wizardslabs.com/docs#get-started/install).

`@promptrun/runner-ui` is **optional** and is not part of `npm install @wizardslabs/promptrun`. Without it, `promptrun run` still works; `promptrun open` starts the engine and attaches the UI when `packages/runner-ui` is available in this repository.

`promptrun init` copies packaged templates (`promptrun.config.ts` + smoke / rag / agent skeletons) that import from `"@wizardslabs/promptrun"`. Filter with `--tag smoke|rag|agent`.

`promptrun generate-tests` turns `{question, context}` JSONL into a `.llm.ts` suite (`test.each` or per-row tests). `--from-docs` writes that JSONL from local documents; review those rows before treating them as a release gate. See the [dataset generator guide](https://promptrunlanding.wizardslabs.com/docs#guide/dataset-generator).

`promptrun upload` POSTs a saved RunResult JSON to PromptRun Cloud (same contract as `run --record`). Prefer it over curl. Offline mock: [`examples/cloud-upload`](../../examples/cloud-upload). Guide: [Cloud upload](https://promptrunlanding.wizardslabs.com/docs#guide/cloud-upload).

`promptrun open` starts the engine API on port **4318** and the visual runner on **4317** (when `@promptrun/runner-ui` is available). It prints the UI health deep-link (`/api/health`) and opens the browser once ready. **Watch mode** (default) reloads the suite catalog when `*.llm.ts` files change and emits `suites:reload` over SSE; pass `--no-watch` to disable.

| Flag | Meaning |
|------|---------|
| `--trace-file` | Opt-in local PromptRun / OTLP-ish JSON (no network, no global TracerProvider) |
| `--trace-format` | `promptrun` (default) or `otlp-json` |
| `--no-ui` | Engine only |
| `--no-browser` | Do not open a browser |
| `--port` / `--ui-port` | Override defaults |
