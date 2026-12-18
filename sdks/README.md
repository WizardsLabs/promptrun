# Companion SDKs

PromptRun’s **primary** surface is the TypeScript monorepo under [`packages/`](../packages) (`@promptrun/core`, CLI, reporters, runner-ui).

| Path | Role |
|------|------|
| [`python/`](./python) | **Companion** — thin Python SDK that emits the same `RunResult` JSON for Cloud ingest. Not full parity with `@promptrun/core`. |

Use TypeScript for the full framework (targets, visual runner, multi-turn agents). Use the Python companion when your harness or data pipeline is already Python-first.
