# @promptrun/core

PromptRun test engine — `suite`, `test`, `expect`, `target`, judges, metrics, recording.

```ts
import { suite, test, expect, target, defineConfig } from "@promptrun/core";
```

## Dependencies (lean by design)

Runtime dependency: **`zod` only**.

OpenAI / Anthropic / Ollama judges and `target.provider` use native **`fetch`** against HTTP APIs. Do **not** install `openai`, `@anthropic-ai/sdk`, LangChain, or similar for PromptRun itself — set `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `OLLAMA_HOST` when you want a live judge, or keep `judge.provider: "mock"` for offline CI.

| Install | Packages |
|---------|----------|
| CI / headless | `@promptrun/core` + `@promptrun/cli` + `@promptrun/reporters` |
| Visual runner | Optional `@promptrun/runner-ui` (Next.js — not pulled by the lean install) |

See [Getting started → Lean install](../../docs/guide/getting-started.md#lean-install--optional-packages).
