# support-bot example

Offline PromptRun suite that shows HTTP mock targets, assertions, tool calls, multi-turn chat, parametrized datasets, a full `expect` API surface smoke (`tests/api-surface.llm.ts`), **per-test flaky options** (`repeat` / `passRate` / `judgeVotes`) via `tests/flaky-shipping.llm.ts`, and **custom `prices` in config** via `tests/custom-prices.llm.ts`.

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
```

Or:

```bash
cd examples/support-bot
pnpm exec promptrun run
```

Open the visual runner (engine + UI, Cypress-open parity):

```bash
pnpm exec promptrun open
# → http://127.0.0.1:4317  ·  health http://127.0.0.1:4317/api/health
```
