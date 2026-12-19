# Vitest and Jest

Run PromptRun assertions inside Vitest or Jest. The adapter records the same assertion results and writes a RunResult JSON for Cloud upload.

## Vitest

```ts
// vitest.config.ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { setupFiles: ["@wizardslabs/promptrun/vitest/setup"] },
});
```

```ts
// refund.eval.ts
import { test, expect, target } from "@wizardslabs/promptrun/vitest";

test("refund policy", async () => {
  const response = await target.http({
    url: "http://localhost:3000/api/chat",
    mockReply: () => "Refunds are available within 30 days.",
  }).ask("Can I return this?");
  expect(response).toMention("refund");
});
```

`expect` here is PromptRun's API (`toMention`, `toSatisfy`), not Vitest's `expect`. Import Vitest's helper under another name if you need both.

The setup file defaults the judge to `mock`. After the file finishes, the adapter writes `.promptrun/results/latest.json`. Set `PROMPTRUN_ADAPTER_RESULTS=0` to skip that write.

## Jest

```ts
import { test, expect, target } from "@wizardslabs/promptrun/jest";
```

Jest must already define the global `test` function. The adapter uses that global and writes the same RunResult file from `afterAll` when Jest provides it.

## Runnable example

[`examples/vitest`](https://github.com/WizardsLabs/promptrun/tree/main/examples/vitest) runs one offline case with the mock judge.

```bash
pnpm --filter vitest-adapter test
```
