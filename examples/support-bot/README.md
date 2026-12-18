# support-bot example

Offline PromptRun suite that shows HTTP mock targets, assertions, tool calls, multi-turn chat, parametrized datasets, and a full `expect` API surface smoke (`tests/api-surface.llm.ts`).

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

Open the engine API for the visual runner:

```bash
pnpm exec promptrun open
```
