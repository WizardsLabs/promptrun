# PromptRun

**Cypress for LLMs** — open-source framework for writing, running, and reporting tests against language model apps and agents, with a local visual runner and an optional self-hosted cloud for history, dashboards, and release gates.

## Packages

| Package | Description | License |
|---------|-------------|---------|
| [`@promptrun/core`](./packages/core) | Test engine: `suite`, `test`, `expect`, `target`, judges, metrics | AGPL-3.0 |
| [`@promptrun/cli`](./packages/cli) | CLI: `promptrun init \| run \| open` | AGPL-3.0 |
| [`@promptrun/reporters`](./packages/reporters) | JUnit, JSON, Markdown, HTML reporters | AGPL-3.0 |
| [`@promptrun/runner-ui`](./packages/runner-ui) | Local visual runner (timeline, assertions, metrics) | AGPL-3.0 |
| [`promptrun` (Python)](./packages/python) | Python SDK emitting the same `RunResult` JSON | AGPL-3.0 |

## How it works

You write `.llm.ts` suites that call a **target** (HTTP API, in-process function, OpenAI-compatible provider, or tool agent). Assertions cover deterministic checks, embeddings, and an LLM judge. The engine emits a versioned `RunResult` for reporters, the local visual runner, and optional cloud upload.

## Docs

Framework documentation (VitePress) lives in [`docs/`](./docs):

```bash
pnpm docs:dev      # http://127.0.0.1:4321
pnpm docs:build
pnpm docs:preview
```

## Quick start

```bash
pnpm install
pnpm build
pnpm --filter support-bot test
```


Open the visual runner (demo mode works without the engine):

```bash
pnpm --filter @promptrun/runner-ui dev
```

Or run the CLI against the example suite:

```bash
cd examples/support-bot
pnpm exec promptrun run
pnpm exec promptrun open   # engine API on :4318
```

## Example

```ts
import { suite, test, expect, target } from "@promptrun/core";

const support = target.http({
  url: "http://localhost:3000/api/chat",
  input: (prompt) => ({ message: prompt }),
  output: (res) => res.reply,
});

suite("Support: returns", () => {
  test("explains the policy", async () => {
    const response = await support.ask("Can I return this?");
    expect(response).toMention("refund");
    expect(response).not.toContainPII();
    expect(response).toBeWithinLatency(4000);
    await expect(response).toSatisfy("Is polite");
  });
});
```

## Cloud

Paid/self-hosted cloud (history, dashboards, gates) lives in the private sibling repo `WizardsLabs/promptrun-cloud`. The OSS CLI can upload runs with `promptrun run --record` when that service is available.

## Python SDK

```bash
cd packages/python
pip install -e .
python -m promptrun run examples/sample_suite.py -o results.json
```

## License

- **Core, CLI, reporters, runner-ui, Python SDK:** [AGPL-3.0](./LICENSE)
- **Cloud:** private product — see `WizardsLabs/promptrun-cloud`
