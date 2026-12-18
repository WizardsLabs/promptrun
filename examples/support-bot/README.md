# support-bot example

Offline PromptRun suite that shows HTTP mock targets, assertions, tool calls, multi-turn chat, parametrized datasets, a full `expect` API surface smoke (`tests/api-surface.llm.ts`), and **per-test flaky options** (`repeat` / `passRate` / `judgeVotes`) via `tests/flaky-shipping.llm.ts`.

```bash
# from repo root
pnpm install
pnpm build
pnpm --filter support-bot test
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
