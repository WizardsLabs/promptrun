---
title: Write your first test
description: Edit the smoke suite promptrun init creates, run it with a mock judge, and open the support-bot example.
---

# Write your first test

`promptrun init` writes `tests/smoke.llm.ts`. This is that first test, with an offline `mockReply` so it passes without a server and without an API key.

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

`mockReply` answers when the HTTP server is down. `toMention`, `toContainPII`, and `toBeWithinLatency` are deterministic. `toSatisfy` is a judge assertion. With the mock judge below, it runs offline.

Minimal config, which is also what `init` writes:

```ts
import { defineConfig } from "@wizardslabs/promptrun";

export default defineConfig({
  testDir: "tests",
  judge: { provider: "mock", votes: 1 },
  reporters: ["json", "junit", "markdown", "html"],
});
```

`judge.provider: "mock"` is the air-gap baseline. PromptRun itself does not phone home. See [Privacy and telemetry](/guide/privacy).

## Run tests

```bash
npx promptrun run
```

Filter by tag. The values are OR. Suite tags and test tags are unioned:

```bash
npx promptrun run --tag smoke
npx promptrun run --tag rag
npx promptrun run --tag agent
npx promptrun run --tag smoke rag
```

If `--tag` matches nothing, PromptRun lists the available tags and exits `1`. Other flags:

```bash
npx promptrun run --repeat 3
npx promptrun run --reporters json,junit
```

The exit code is `1` when any test is `failed` or `error`, or when an explicit `--tag` matches zero tests. Status `flaky` still exits `0`.

Reporters write under `.promptrun/results/`. The full flag list is [CLI and config](/guide/cli-config).

## Try the example suite

The framework repository ships a runnable example. Your own project uses `npx promptrun` after `npm install @wizardslabs/promptrun`. Inside that checkout:

```bash
cd examples/support-bot
pnpm exec promptrun run
pnpm exec promptrun open
```

`support-bot` is the suite the landing page shows. After `run`, open the visual runner and inspect the case.

More on suites, tags, `test.each`, and flaky thresholds: [Writing tests](/guide/writing-tests). Targets: [Targets](/guide/targets).
