# packages/core

Workspace source for the PromptRun test engine — `suite`, `test`, `expect`, `target`, judges, metrics, recording. Consumers install the published package:

```bash
npm install @wizardslabs/promptrun
```

```ts
import { suite, test, expect, target, defineConfig } from "@wizardslabs/promptrun";
```

## Dependencies (lean by design)

The published package depends on **`zod`**, **`commander`**, and **`tsx`**. This workspace package’s own runtime dependency is **`zod` only**.

OpenAI / Anthropic / Ollama judges and `target.provider` use native **`fetch`** against HTTP APIs. Do **not** install `openai`, `@anthropic-ai/sdk`, LangChain, or similar for PromptRun itself — set `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `OLLAMA_HOST` when you want a live judge, or keep `judge.provider: "mock"` for offline CI.

| Install | What you get |
|---------|----------------|
| `npm install @wizardslabs/promptrun` | CLI, this engine, reporters |
| Visual runner | `packages/runner-ui` in this repository (Next.js — not pulled by the npm package) |

See [Getting started → Lean install](../../docs/guide/getting-started.md#lean-install--optional-packages).
