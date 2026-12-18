# CI

PromptRun fits standard Node CI: install, build, run suites, upload artifacts. Flaky tests exit `0` by default — tighten `passRate` if you want soft failures to fail the job.

## GitHub Actions example

This matches the workflow in this repository (`.github/workflows/promptrun.yml`):

```yaml
name: PromptRun

on:
  push:
    branches: [main]
  pull_request:

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      # version from package.json "packageManager"
      - uses: pnpm/action-setup@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: pnpm

      - name: Install
        run: pnpm install

      - name: Build
        run: pnpm build

      - name: Unit tests (core)
        run: pnpm --filter @promptrun/core test

      - name: Example suite
        run: pnpm --filter support-bot test

      - name: Build runner UI
        run: pnpm build:ui

      - name: Upload reports
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: promptrun-reports
          path: examples/support-bot/.promptrun/results/
          if-no-files-found: ignore

      - name: Record to cloud (optional)
        if: ${{ env.PROMPTRUN_CLOUD_TOKEN != '' }}
        working-directory: examples/support-bot
        run: pnpm exec promptrun run --record
        env:
          PROMPTRUN_CLOUD_TOKEN: ${{ secrets.PROMPTRUN_CLOUD_TOKEN }}
          PROMPTRUN_CLOUD_URL: ${{ secrets.PROMPTRUN_CLOUD_URL }}
```

## Minimal consumer project

If PromptRun is a dependency of your app (not this monorepo):

```yaml
- name: PromptRun suite
  run: pnpm exec promptrun run --reporters junit,json
  env:
    OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }} # only if you use a live judge/provider

- uses: actions/upload-artifact@v4
  if: always()
  with:
    name: promptrun-reports
    path: .promptrun/results/
```

## CI recommendations

| Topic | Recommendation |
|-------|----------------|
| Judge | Prefer `provider: "mock"` for PR smoke; live judge on nightly / release |
| Budget | Set `budget.maxCostUsd` when using paid models |
| Tags | `promptrun run --tag smoke` on every PR; full suite on main |
| Reports | Keep `junit` for GitHub / Jenkins test reporting |
| Cloud | Gate `--record` on `PROMPTRUN_CLOUD_TOKEN` so forks don’t fail |

See [CLI & config](./cli-config) for upload modes and [Judge & embeddings](./judge-embeddings) for offline vs live judges.
