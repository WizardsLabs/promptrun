# support-bot example

Offline PromptRun suite that shows HTTP mock targets, assertions, tool calls, multi-turn chat, parametrized datasets, a full `expect` API surface smoke (`tests/api-surface.llm.ts`), **per-test flaky options** (`repeat` / `passRate` / `judgeVotes`) via `tests/flaky-shipping.llm.ts`, **custom `prices` in config** via `tests/custom-prices.llm.ts`, and an **exported-from-runner** stub (`tests/exported-from-runner.llm.ts`) matching visual-runner **Save as test**.

```bash
# from repo root
pnpm install
pnpm build
pnpm --filter support-bot test
```

Reports land in `.promptrun/results/`. Markdown/HTML separate **app** vs **judge** cost (see `packages/reporters` unit tests for a support-bot-shaped fixture snapshot).

```bash
# assert reporter cost breakdown (CI)
pnpm --filter @promptrun/reporters test

# opt-in local trace export + schema validation (CI offline path)
pnpm --filter support-bot test:trace
```

Or:

```bash
cd examples/support-bot
pnpm exec promptrun run
pnpm exec promptrun run --trace-file .promptrun/trace.json
node scripts/validate-trace.mjs .promptrun/trace.json
```

`--trace-file` is **opt-in**, writes a local JSON file only (PromptRun or OTLP-ish), and never registers a global OpenTelemetry `TracerProvider`. See [Privacy](https://promptrunlanding.wizardslabs.com/docs#guide/privacy).
Open the visual runner (engine + UI, Cypress-open parity). **Watch mode** is on by default — editing `tests/*.llm.ts` reloads the suite catalog and flashes the UI watch indicator:

```bash
pnpm exec promptrun open
# → http://127.0.0.1:4317  ·  health http://127.0.0.1:4317/api/health
# → engine watchMode: true  ·  GET http://127.0.0.1:4318/api/watch

# smoke: touch a suite and confirm generation bumps
#   echo "" >> tests/api-surface.llm.ts
#   curl -s http://127.0.0.1:4318/api/watch | jq .generation
```

Use `promptrun open --no-watch` for a frozen catalog. See [Visual runner → Watch mode](https://promptrunlanding.wizardslabs.com/docs#guide/visual-runner).

In the case timeline, **Save as test** downloads a stub `.llm.ts` from the conversation rail (offline; no telemetry). Demo walkthrough + CI shape checks: [Visual runner — Save conversation as test](https://promptrunlanding.wizardslabs.com/docs#guide/visual-runner).

Live single-case rerun (engine SSE smoke, no browser):

```bash
pnpm --filter support-bot smoke:rerun
# POST /api/run/:testId + GET /api/events against a local engine
```

In the UI: select a case → **Rerun** → watch the live progress strip (SSE). See [Visual runner](https://promptrunlanding.wizardslabs.com/docs#guide/visual-runner).

