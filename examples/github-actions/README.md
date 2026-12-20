# GitHub Actions example

[`promptrun.yml`](./promptrun.yml) is a workflow to copy into your own app at
`.github/workflows/promptrun.yml`. It runs your PromptRun suites with the
official composite action, uploads the reports, and posts a sticky summary
comment on pull requests.

It lives here, not under `.github/workflows/`, so it does not run in this
repository. The framework tests the actions themselves in
[`.github/workflows/actions-smoke.yml`](../../.github/workflows/actions-smoke.yml).

See [CI](../../docs/guide/ci.md) for every input and output.

Prefer fewer lines? Call the reusable workflow instead of copying steps:

```yaml
jobs:
  promptrun:
    uses: WizardsLabs/promptrun/.github/workflows/promptrun-ci.yml@v1
    permissions:
      contents: read
      pull-requests: write
    secrets: inherit
```
