# @promptrun/cli

```bash
promptrun init
promptrun run --tag smoke --repeat 3 --record
promptrun run --trace-file .promptrun/trace.json   # opt-in local file only
promptrun generate-tests dataset/faq.jsonl -o tests/generated.llm.ts
promptrun comment-pr --results .promptrun/results --dry-run
promptrun open
```

`promptrun init` copies packaged `templates/` (`promptrun.config.ts` + smoke / rag / agent skeletons). Filter with `--tag smoke|rag|agent`.

<<<<<<< HEAD
`promptrun generate-tests` turns `{question, context}` JSONL into a `.llm.ts` suite (`test.each` or per-row tests). See the [dataset generator guide](../../docs/guide/dataset-generator.md).

`promptrun open` starts the engine API on port **4318** and the visual runner on **4317** (when `@promptrun/runner-ui` is available). It prints the UI health deep-link (`/api/health`) and opens the browser once ready.
=======
`promptrun open` starts the engine API on port **4318** and the visual runner on **4317** (when `@promptrun/runner-ui` is available). It prints the UI health deep-link (`/api/health`) and opens the browser once ready. **Watch mode** (default) reloads the suite catalog when `*.llm.ts` files change and emits `suites:reload` over SSE; pass `--no-watch` to disable.
>>>>>>> 57cb006 (feat(engine): reliable watch-mode suite reload (H3))

| Flag | Meaning |
|------|---------|
| `--trace-file` | Opt-in local PromptRun / OTLP-ish JSON (no network, no global TracerProvider) |
| `--trace-format` | `promptrun` (default) or `otlp-json` |
| `--no-ui` | Engine only |
| `--no-browser` | Do not open a browser |
| `--port` / `--ui-port` | Override defaults |
