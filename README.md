# PromptRun

**Cypress for LLMs** — an open-source testing framework for language-model apps and agents. Write suites like Playwright/Cypress, run them in your network (local or CI), inspect failures in a visual runner, and optionally upload results to PromptRun Cloud.

## How it works

```text
*.llm.ts tests  →  target (HTTP / function / provider / agent)
                        ↓
                  your app or model
                        ↓
            assertions (exact · semantic · LLM judge)
                        ↓
                   RunResult JSON
              ↙        ↓         ↘
        reporters   visual runner   cloud (--record)
```

1. Point a **target** at your chatbot or agent (HTTP endpoint, in-process function, model provider, or agent with tools).
2. Write **suites** in TypeScript (`.llm.ts`) with readable assertions.
3. `promptrun run` executes them headlessly (CI-friendly). `promptrun open` starts the engine API and visual runner (Cypress-open parity).
4. Each step records latency, tokens, and estimated cost. Flaky cases can use `repeat` + `passRate`.

**Privacy:** no silent telemetry or analytics SDKs — see [`docs/guide/privacy.md`](./docs/guide/privacy.md).

## Docs

Product docs live in [`docs/`](./docs). Public `/docs` is generated from this
repository's `main` branch. A docs change here is enough to update those pages
once the site publish workflow can upload them. The site does not keep a second
hand-edited copy. See [`docs/README.md`](./docs/README.md).

Preview the same sources locally with VitePress:

```bash
pnpm docs:dev      # http://127.0.0.1:4321
pnpm docs:build
pnpm docs:preview
```

See [`docs/README.md`](./docs/README.md) for the publish path.

## Layout & roles

| Role | Path | What it is |
|------|------|------------|
| **Primary** | [`packages/`](./packages) | TypeScript framework — engine, CLI, reporters, visual runner |
| **Companion** | [`sdks/python`](./sdks/python) | Thin Python SDK / RunResult emitter — not full parity with the TypeScript engine |

### Primary packages (TypeScript)

Published to npm as one package, **`promptrun`**. The monorepo splits the same code into workspace packages:

| Package | Description | License |
|---------|-------------|---------|
| [`promptrun`](./packages/promptrun) | What you install: CLI, engine, reporters | AGPL-3.0 |
| [`packages/core`](./packages/core) | Test engine: `suite`, `test`, `expect`, `target`, judges, metrics (`zod` only) | AGPL-3.0 |
| [`packages/cli`](./packages/cli) | CLI: `promptrun init \| run \| open \| upload` | AGPL-3.0 |
| [`packages/reporters`](./packages/reporters) | JUnit, JSON, Markdown, HTML reporters | AGPL-3.0 |
| [`packages/runner-ui`](./packages/runner-ui) | Local visual runner (optional — Next.js; not in the npm package) | AGPL-3.0 |

Provider SDKs are not required (native `fetch`). See [docs/guide/getting-started.md](./docs/guide/getting-started.md#lean-install--optional-packages).

## Install

```bash
npm install @wizardslabs/promptrun
npx promptrun init
npx promptrun run
```

`npm install -D @wizardslabs/promptrun` is the same package as a dev dependency. Import from `@wizardslabs/promptrun`:

```ts
import { suite, test, expect, target } from "@wizardslabs/promptrun";
```

## Work on this repository

```bash
pnpm install
pnpm build
pnpm --filter support-bot test
pnpm --filter safety-smoke test
pnpm --filter prompt-injection test  # toRefuse / not.toLeakSystemPrompt template
pnpm --filter streaming-chat test   # SSE/NDJSON + TTFT asserts
```

Maintainers publish `@wizardslabs/promptrun` from `main` with [`.github/workflows/publish.yml`](./.github/workflows/publish.yml) and npm trusted publishing. See [Publishing the npm package](./docs/guide/ci.md#publishing-the-npm-package).

Against the example suite — run tests, then open the visual runner (engine + UI):

```bash
cd examples/support-bot
pnpm exec promptrun run
pnpm exec promptrun open   # engine :4318 + UI :4317 · health http://127.0.0.1:4317/api/health
```

Demo-only UI (no engine): `pnpm --filter @promptrun/runner-ui dev`.

## Example

```ts
import { suite, test, expect, target } from "@wizardslabs/promptrun";

const support = target.http({
  url: "http://localhost:3000/api/chat",
  input: (prompt) => ({ message: prompt }),
  output: (res) => res.reply,
});

suite("Support: returns", () => {
  test("explains the refund policy", async () => {
    const response = await support.ask("Can I return this?");
    expect(response).toMention("refund");
    expect(response).not.toContainPII();
    expect(response).toBeWithinLatency(4000);
    await expect(response).toSatisfy("Is polite and helpful");
  });
});
```

## Cloud

Paid/self-hosted cloud (history, dashboards, gates) lives in the private sibling repo [`WizardsLabs/promptrun-cloud`](https://github.com/WizardsLabs/promptrun-cloud). Upload a just-finished run with `promptrun run --record`, or a saved JSON with `promptrun upload results.json` (prefer the helper over curl). Offline mock: `examples/cloud-upload/`.

## Python companion SDK

Kept in this monorepo under [`sdks/python`](./sdks/python) — a thin companion for Python-first harnesses, not a second framework. HTTP target + tool/cost/latency asserts (optional real judge). Offline examples in CI:

```bash
cd sdks/python
pip install -e .
python -m promptrun run examples/sample_suite.py -o results.json
python -m promptrun run examples/http_target_suite.py -o results-http.json
```

See [Python companion SDK guide](./docs/guide/python-sdk.md).

## License

- **Core, CLI, reporters, runner-ui, Python companion SDK:** [AGPL-3.0](./LICENSE)
- **Cloud:** private product — see [`WizardsLabs/promptrun-cloud`](https://github.com/WizardsLabs/promptrun-cloud)
