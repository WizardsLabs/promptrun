# Getting started

This guide gets you from install to a green first run.

**Primary = TypeScript.** Suites (`.llm.ts`), the CLI, reporters, and the visual runner live under `packages/`. **Companion = Python** (`sdks/python`) — a thin RunResult emitter for Python-first harnesses, not full framework parity. Start here with TypeScript; jump to the [Python companion SDK](./python-sdk) only when you need that path.

## Requirements

- Node.js **≥ 20**
- Python **≥ 3.10** only if you use the [companion SDK](./python-sdk)

## Install

```bash
npm install @wizardslabs/promptrun
```

In an application repository, record it as a dev dependency with `npm install -D @wizardslabs/promptrun`. pnpm, yarn, and bun use the same package name (`pnpm add -D @wizardslabs/promptrun`).

That one package provides the `promptrun` CLI, the test API (`suite`, `test`, `expect`, `target`, `defineConfig`), and reporters. Import them from `@wizardslabs/promptrun`:

```ts
import { suite, test, expect, target, defineConfig } from "@wizardslabs/promptrun";
```

## Lean install & optional packages

PromptRun is intentionally **slim**. `npm install @wizardslabs/promptrun` pulls `zod`, `commander`, and `tsx`. It does **not** bundle OpenAI/Anthropic SDKs, LangChain, Playwright, Chromium, or the Next.js visual runner. Judges and `target.provider` talk HTTP via native `fetch`.

| What you need | Install |
|---------------|---------|
| Headless CI / `promptrun run` | `npm install @wizardslabs/promptrun` |
| Visual runner (`promptrun open` UI) | Not on npm. In this repository, build `packages/runner-ui` (Next.js — **skip in CI**) |
| Live OpenAI / Anthropic judge | **No extra npm package** — set `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` (or `judge.apiKey`) |
| Local Ollama judge | **No extra npm package** — run Ollama; set `judge.provider: "ollama"` |
| Your app’s own SDK | Install `openai` / `@anthropic-ai/sdk` / etc. for **your** code only — not peers of PromptRun |

Treat provider SDKs and the visual runner as **optional peers of your app**, not of `promptrun`. From this monorepo, when you want the UI:

```bash
pnpm --filter @promptrun/runner-ui build
pnpm exec promptrun open
```

CI in this repo also runs `pnpm check:lean-deps` so the published package stays on that allow-list and logs a packed-tarball size note.

## Scaffold with `promptrun init`

From your project root:

```bash
npx promptrun init
```

This copies packaged templates (idempotent — existing files are skipped):

| Path | Role | Tag |
|------|------|-----|
| `promptrun.config.ts` | Mock judge, reporters, budget defaults | — |
| `.env.example` | Commented `PROMPTRUN_CLOUD_URL` and `PROMPTRUN_CLOUD_TOKEN` | — |
| `tests/smoke.llm.ts` | HTTP `mockReply` smoke suite | `smoke` |
| `tests/rag.llm.ts` | Stub retriever + context asserts | `rag` |
| `tests/agent.llm.ts` | `mockTools` + tool-order asserts | `agent` |

These skeletons are the runnable examples you start from — edit them, or add new `*.llm.ts` files beside them.

To upload runs to PromptRun Cloud, copy `.env.example` to `.env` and set `PROMPTRUN_CLOUD_URL` and `PROMPTRUN_CLOUD_TOKEN`. The CLI reads that file from the directory you run `promptrun` in. See [Cloud upload](./cloud-upload).

## Write your first test

Edit `tests/smoke.llm.ts` (or create `tests/returns.llm.ts`):

```ts
import { suite, test, expect, target } from "@wizardslabs/promptrun";

const support = target.http({
  url: "http://localhost:3000/api/chat",
  input: (prompt) => ({ message: prompt }),
  output: (res) => res.reply as string,
  // Offline fallback when the server is down:
  mockReply: (prompt) =>
    prompt.toLowerCase().includes("return")
      ? "You can request a refund within 30 days."
      : "How can I help?",
});

suite("Support: returns", { tags: ["smoke"] }, () => {
  test("explains the policy", async () => {
    const response = await support.ask("Can I return this?");
    expect(response).toMention("refund");
    expect(response).not.toContainPII();
    expect(response).toBeWithinLatency(4000);
    await expect(response).toSatisfy("Is polite");
  });
});
```

Minimal config (also what `init` writes):

```ts
import { defineConfig } from "@wizardslabs/promptrun";

export default defineConfig({
  testDir: "tests",
  judge: { provider: "mock", votes: 1 },
  reporters: ["json", "junit", "markdown", "html"],
});
```

With `judge.provider: "mock"`, semantic assertions work offline — no API key required. That mock-only path is the airgap / privacy baseline: PromptRun itself never phones home (see [Privacy & telemetry](./privacy)).

## Run tests

```bash
npx promptrun run
```

Filter by tags (OR). Suite tags and test tags are **unioned**:

```bash
npx promptrun run --tag smoke
npx promptrun run --tag rag
npx promptrun run --tag agent
npx promptrun run --tag smoke rag
```

If `--tag` matches nothing, PromptRun lists available tags and exits `1` (typo guard). Other useful flags:

```bash
npx promptrun run --repeat 3
npx promptrun run --reporters json,junit
```

Exit code is `1` when any test is `failed` or `error`, or when an explicit `--tag` matches zero tests. Status `flaky` still exits `0`.

## Open the visual runner

```bash
npx promptrun open
```

One command starts the engine API (`127.0.0.1:4318`) and the visual runner (`:4317`), then prints the [health deep-link](./visual-runner) (`http://127.0.0.1:4317/api/health`). Use `--no-ui` for the engine only, or `--no-browser` to skip opening a tab. See [Visual runner](./visual-runner).

## Try the example suite

```bash
cd examples/support-bot
pnpm exec promptrun run
pnpm exec promptrun open
```

That example lives in this repository and uses the workspace CLI. Your own project uses `npx promptrun` after `npm install @wizardslabs/promptrun`.

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| `Cannot find package '@wizardslabs/promptrun'` | `npm install @wizardslabs/promptrun`, then `npx promptrun …`. Suites import from `"@wizardslabs/promptrun"`. |
| Install feels huge / Next.js appeared | You built `packages/runner-ui` or cloned the monorepo. For CI, `npm install @wizardslabs/promptrun` is enough — the UI is **optional** and not part of that package. |
| Prompted to install `openai` / Anthropic SDK | Not required for PromptRun. Use env keys + `judge.provider`, or stay on `mock`. Install SDKs only if *your* app imports them. |
| Live judge fails with auth / network errors | Check `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`, or switch to `judge: { provider: "mock" }` for offline CI. |
| `promptrun open` has no UI | Engine still starts on `:4318`. The Next.js UI is in this repository (`packages/runner-ui`), or use `--no-ui` (see [Visual runner](./visual-runner)). |
| `tsx` / TypeScript suite won’t load | `promptrun` depends on `tsx` to run `.llm.ts`. Reinstall the package; Node **≥ 20**. |
| Unexpected analytics / telemetry packages | PromptRun ships none. CI runs `pnpm check:telemetry` — see [Privacy & telemetry](./privacy). |

## Work on this repository

Contributors clone the monorepo (pnpm 9, `packageManager: pnpm@9.15.0`):

```bash
git clone https://github.com/WizardsLabs/promptrun.git
cd promptrun
pnpm install
pnpm build
```

The published package is assembled from `packages/core`, `packages/cli`, and `packages/reporters`. Example suites in `examples/` run against those workspace packages. Maintainers publish `@wizardslabs/promptrun` from `main` with npm trusted publishing — see [CI — Publishing the npm package](./ci#publishing-the-npm-package).

## Next steps

- [Writing tests](./writing-tests) — suites, tags, parametrization, flaky thresholds
- [Targets](./targets) — HTTP, fn, provider, agent, multi-turn
- [Assertions](./assertions) — full assertion catalog
- [Python companion SDK](./python-sdk) — thin RunResult emitter when your harness is Python-first
- [Privacy & telemetry](./privacy) — zero silent egress
