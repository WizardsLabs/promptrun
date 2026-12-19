# promptrun

**Cypress for LLMs.** Test language-model apps and agents on your machine.

Docs: [https://promptrunlanding.wizardslabs.com/docs](https://promptrunlanding.wizardslabs.com/docs)

## Install

```bash
npm install @wizardslabs/promptrun
```

In an application repository, install it as a dev dependency:

```bash
npm install -D @wizardslabs/promptrun
```

Node.js 20 or newer. The package includes the CLI, the test API, and reporters (`zod`, `commander`, `tsx`). It does not install provider SDKs or the visual runner UI.

## Scaffold and run

```bash
npx promptrun init
npx promptrun run
```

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
  });
});
```

Other entry points:

```ts
import { defineConfig } from "@wizardslabs/promptrun";
import { RunResultSchema } from "@wizardslabs/promptrun/schema";
import { writeReports } from "@wizardslabs/promptrun/reporters";
```

## Commands

```bash
npx promptrun init
npx promptrun run --tag smoke
npx promptrun open
npx promptrun upload results.json
npx promptrun generate-tests dataset/faq.jsonl -o tests/generated.llm.ts
npx promptrun generate-tests --from-docs ./kb --out dataset/faq.jsonl
```

`promptrun open` starts the engine API. The Next.js visual runner ships in the [monorepo](https://github.com/WizardsLabs/promptrun) (`packages/runner-ui`) and is not part of this install.

## License

[AGPL-3.0](https://github.com/WizardsLabs/promptrun/blob/main/LICENSE)
