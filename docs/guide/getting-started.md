# Getting started

This guide gets you from install to a green first run.

## Requirements

- Node.js **≥ 20**
- pnpm **9** (the monorepo uses `packageManager: pnpm@9.15.0`)

## Install

### From the monorepo (this repo)

```bash
git clone https://github.com/WizardsLabs/promptrun.git
cd promptrun
pnpm install
pnpm build
```

### In your own project

```bash
pnpm add -D @promptrun/core @promptrun/cli @promptrun/reporters
```

## Scaffold with `promptrun init`

From your project root:

```bash
pnpm exec promptrun init
```

This creates (idempotently):

- `promptrun.config.ts` — defaults for test dir, judge, reporters, budget
- `tests/example.llm.ts` — a starter suite

## Write your first test

Edit `tests/example.llm.ts` (or create `tests/returns.llm.ts`):

```ts
import { suite, test, expect, target } from "@promptrun/core";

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

Minimal config:

```ts
import { defineConfig } from "@promptrun/core";

export default defineConfig({
  testDir: "tests",
  judge: { provider: "mock", votes: 1 },
  reporters: ["json", "junit", "markdown", "html"],
});
```

With `judge.provider: "mock"`, semantic assertions work offline — no API key required.

## Run tests

```bash
pnpm exec promptrun run
```

Useful flags:

```bash
pnpm exec promptrun run --tag smoke
pnpm exec promptrun run --repeat 3
pnpm exec promptrun run --reporters json,junit
```

Exit code is `1` when any test is `failed` or `error`. Status `flaky` still exits `0`.

## Open the visual runner

```bash
pnpm exec promptrun open
```

By default the engine API listens on `127.0.0.1:4318`. Start the UI (from this monorepo):

```bash
pnpm --filter @promptrun/runner-ui dev
```

The UI (default `:4317`) talks to the engine via `PROMPTRUN_ENGINE_URL`. See [Visual runner](./visual-runner).

## Try the example suite

```bash
cd examples/support-bot
pnpm exec promptrun run
pnpm exec promptrun open
```

## Next steps

- [Writing tests](./writing-tests) — suites, tags, parametrization, flaky thresholds
- [Targets](./targets) — HTTP, fn, provider, agent, multi-turn
- [Assertions](./assertions) — full assertion catalog
