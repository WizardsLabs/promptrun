# Model matrix

Compare the same suite across named targets. PromptRun runs every case once per target and writes a grid of pass/fail, cost, and latency.

This compares targets you configure. It is a local run.

Runnable offline example: [`examples/model-matrix`](https://github.com/WizardsLabs/promptrun/tree/main/examples/model-matrix).

## Config

```ts
import { defineConfig, target } from "@wizardslabs/promptrun";

export default defineConfig({
  matrix: {
    targets: [
      { name: "gpt", target: target.provider({ model: "gpt-4o-mini" }) },
      {
        name: "claude",
        target: target.provider({
          model: "claude-3-5-haiku-latest",
          baseUrl: "https://api.anthropic.com/v1",
        }),
      },
    ],
  },
});
```

Suites call `matrixTarget()` so each cell uses the active target:

```ts
import { suite, test, expect, matrixTarget } from "@wizardslabs/promptrun";

const bot = matrixTarget();

suite("refunds", () => {
  test("explains the window", async () => {
    const response = await bot.ask("Can I return this?");
    expect(response).toMention("refund");
  });
});
```

## Run

```bash
promptrun run --matrix
promptrun open
```

The CLI writes one RunResult per target (`matrix-<name>.json`) and `matrix.json`. The visual runner opens that grid at `/matrix`: case × target, pass/fail, cost, and latency.

CI for the example uses mock `mockReply` providers, so the matrix stays offline.

## What it writes

| File | Contents |
|------|----------|
| `.promptrun/results/matrix-<name>.json` | Full RunResult for that target |
| `.promptrun/results/matrix.json` | Grid summary the runner reads |
| `.promptrun/results/latest.json` | Last cell that ran |
