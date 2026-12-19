# PR comment reporter example

Offline fixture that exercises PromptRun’s sticky PR comment Markdown (pass / fail / flaky / cost). Safe for CI — no GitHub API and no LLMs.

## Run locally

```bash
# From repo root (after pnpm build)
pnpm --filter pr-comment test

# Or print the comment body via CLI dry-run
pnpm --filter pr-comment comment:dry-run
```

## Consumer workflow (copy/paste)

```yaml
permissions:
  contents: read
  pull-requests: write

jobs:
  promptrun:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci

      - uses: WizardsLabs/promptrun/actions/promptrun@main
        with:
          reporters: json junit markdown

      - uses: WizardsLabs/promptrun/actions/promptrun-pr-comment@main
        if: github.event_name == 'pull_request'
        with:
          results-path: .promptrun/results
```

For forks or jobs without write permission, set `dry-run: true` on the comment Action.

See [CI guide — PR comment reporter](https://promptrunlanding.wizardslabs.com/docs#guide/ci).
