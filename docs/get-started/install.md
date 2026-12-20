---
title: Install
description: Install PromptRun with npm install @wizardslabs/promptrun, then scaffold a project with promptrun init.
---

# Install

Install the framework from npm, then scaffold a project with `promptrun init`. The first test on the next page runs offline with a mock judge.

## Requirements

- Node.js 20 or newer
- Python 3.10 or newer only if you use the [Python companion SDK](/guide/python-sdk)

## Install

```bash
npm install @wizardslabs/promptrun
```

In an application repository, record it as a dev dependency:

```bash
npm install -D @wizardslabs/promptrun
```

pnpm, yarn, and bun use the same package name (`pnpm add -D @wizardslabs/promptrun`). That one package provides the `promptrun` CLI, the test API, and reporters. Import them from `@wizardslabs/promptrun`:

```ts
import { suite, test, expect, target, defineConfig } from "@wizardslabs/promptrun";
```

## Lean install & optional packages

PromptRun is intentionally slim. `npm install @wizardslabs/promptrun` pulls `zod`, `commander`, and `tsx`. It does not bundle the OpenAI or Anthropic SDKs, LangChain, Playwright, Chromium, or the Next.js visual runner. Judges and `target.provider` talk HTTP through native `fetch`.

| What you need | Install |
| --- | --- |
| Headless CI / `promptrun run` | `npm install @wizardslabs/promptrun` |
| Visual runner (`promptrun open` UI) | Not part of the npm package. It lives in the framework repository as `packages/runner-ui` (Next.js). Skip it in CI. |
| Live OpenAI or Anthropic judge | No extra npm package. Set `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`, or `judge.apiKey`. |
| Local Ollama judge | No extra npm package. Run Ollama and set `judge.provider: "ollama"`. |
| Your app's own SDK | Install `openai`, `@anthropic-ai/sdk`, or similar for your code only. They are not peers of PromptRun. |

The framework repository builds the UI only when you want it:

```bash
pnpm --filter @promptrun/runner-ui build
pnpm exec promptrun open
```

`promptrun open` attaches the UI when `packages/runner-ui` resolves. CI in the framework repo also runs `pnpm check:lean-deps` so the published package stays on a small allow-list.

## Scaffold with `promptrun init`

From your project root:

```bash
npx promptrun init
```

This copies packaged templates. It is safe to re-run: existing files are skipped. The templates import from `"promptrun"`.

| Path | Role | Tag |
| --- | --- | --- |
| `promptrun.config.ts` | Mock judge, reporters, budget defaults | — |
| `.env.example` | Commented `PROMPTRUN_CLOUD_URL` and `PROMPTRUN_CLOUD_TOKEN` | — |
| `tests/smoke.llm.ts` | HTTP `mockReply` smoke suite | `smoke` |
| `tests/rag.llm.ts` | Stub retriever and context asserts | `rag` |
| `tests/agent.llm.ts` | `mockTools` and tool-order asserts | `agent` |

Edit those files, or add new `*.llm.ts` files beside them. The next page walks through the smoke test.

## Connect PromptRun Cloud

Optional. Log in at [cloud.promptrun.dev](https://cloud.promptrun.dev), create an API token, and copy the secret once. Save it in `.env` in the project root:

```bash
PROMPTRUN_CLOUD_URL=https://cloud.promptrun.dev
PROMPTRUN_CLOUD_TOKEN=<the token you copied>
```

`promptrun` reads those names from `.env`. A variable already set in the shell is kept. The command is `promptrun run --record`. Details are on [Cloud](/get-started/cloud). `promptrun init` writes `.env.example` with the same names commented out.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Cannot find package '@wizardslabs/promptrun'` | Run `npm install @wizardslabs/promptrun`, then `npx promptrun …`. Suites import from `"@wizardslabs/promptrun"`. |
| Install feels huge, or Next.js appeared | You built `packages/runner-ui` or cloned the framework repository. For CI, `npm install @wizardslabs/promptrun` is enough. The UI is optional. |
| Prompted to install `openai` or the Anthropic SDK | Not required for PromptRun. Use env keys and `judge.provider`, or stay on `mock`. Install an SDK only if your app imports it. |
| Live judge fails with auth or network errors | Check `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`, or switch to `judge: { provider: "mock" }` for offline CI. |
| `promptrun open` has no UI | The engine still starts on `:4318`. The Next.js UI is `packages/runner-ui` in the framework repository, or pass `--no-ui`. See [Open the visual runner](/get-started/visual-runner). |
| `tsx` or a TypeScript suite will not load | `promptrun` depends on `tsx` to run `.llm.ts`. Reinstall the package, and use Node.js 20 or newer. |
| Unexpected analytics or telemetry packages | PromptRun ships none. CI runs `pnpm check:telemetry`. See [Privacy and telemetry](/guide/privacy). |

## Work on the framework

Contributors clone the repository (pnpm 9). That checkout is how you change PromptRun itself, not how an app installs it:

```bash
git clone https://github.com/WizardsLabs/promptrun.git
cd promptrun
pnpm install
pnpm build
```
