# @promptrun/cli

```bash
promptrun init
promptrun run --tag smoke --repeat 3 --record
promptrun run --trace-file .promptrun/trace.json   # opt-in local file only
promptrun comment-pr --results .promptrun/results --dry-run
promptrun open
```

`promptrun init` copies packaged `templates/` (`promptrun.config.ts` + smoke / rag / agent skeletons). Filter with `--tag smoke|rag|agent`.

`promptrun open` starts the engine API on port **4318** and the visual runner on **4317** (when `@promptrun/runner-ui` is available). It prints the UI health deep-link (`/api/health`) and opens the browser once ready.

| Flag | Meaning |
|------|---------|
| `--trace-file` | Opt-in local PromptRun / OTLP-ish JSON (no network, no global TracerProvider) |
| `--trace-format` | `promptrun` (default) or `otlp-json` |
| `--no-ui` | Engine only |
| `--no-browser` | Do not open a browser |
| `--port` / `--ui-port` | Override defaults |
