# PromptRun

**Cypress for LLMs** — open-source testing framework for language-model apps and agents.

Product documentation: [https://promptrunlanding.wizardslabs.com/docs](https://promptrunlanding.wizardslabs.com/docs)

Install and first run:

```bash
npm install @wizardslabs/promptrun
npx promptrun init
npx promptrun run
```

## This repository

| Path | Role |
|------|------|
| [`packages/`](./packages) | TypeScript framework (engine, CLI, reporters, visual runner) |
| [`examples/`](./examples) | Runnable offline example suites |
| [`sdks/python`](./sdks/python) | Thin Python companion SDK |
| [`actions/`](./actions) | GitHub Actions |

Published npm package: `@wizardslabs/promptrun`. Work on this checkout:

```bash
pnpm install
pnpm build
pnpm test
```

Example suite and visual runner:

```bash
cd examples/support-bot
pnpm exec promptrun run
pnpm exec promptrun open
```

PromptRun Cloud is the hosted service at [https://promptrun.wizardslabs.com](https://promptrun.wizardslabs.com). Upload a finished run with `promptrun run --record` or `promptrun upload results.json`.

## License

[AGPL-3.0](./LICENSE)
