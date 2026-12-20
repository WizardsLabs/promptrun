# CI

PromptRun fits standard Node CI: install, build, run suites, upload artifacts. Flaky tests exit `0` by default — tighten `passRate` if you want soft failures to fail the job.

## Reusable workflow (quickest)

One job in your repository runs everything: checkout, Node setup, dependency install (npm, pnpm, yarn, or bun, detected from the lockfile), `promptrun run`, report upload, and a sticky pull request comment.

```yaml
name: PromptRun

on:
  push:
    branches: [main]
  pull_request:

jobs:
  promptrun:
    uses: WizardsLabs/promptrun/.github/workflows/promptrun-ci.yml@v1
    permissions:
      contents: read
      pull-requests: write # PR comment; set pr-comment: false to drop it
    secrets: inherit # API keys for live targets or judges, Cloud token
    with:
      working-directory: .
      args: --tag smoke
```

| Input | Default | Description |
|-------|---------|-------------|
| `working-directory` | `.` | Directory with `promptrun.config.ts` / tests |
| `node-version` | `20` | Node.js version |
| `package-manager` | _(lockfile)_ | `npm`, `pnpm`, `yarn`, or `bun` |
| `install-command` | _(frozen install)_ | Override the install command |
| `version` | _(empty)_ | Install `@wizardslabs/promptrun@<version>` when it is not a dependency |
| `args` | _(empty)_ | Extra flags for `promptrun run` |
| `reporters` | `json junit markdown` | Space-separated reporters |
| `artifact-name` | `promptrun-reports` | Artifact name |
| `pr-comment` | `true` | Post the sticky results comment on pull requests |

With `secrets: inherit`, these repository secrets reach `promptrun run` as environment variables when they exist: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `GROQ_API_KEY`, `AZURE_OPENAI_API_KEY`, `PROMPTRUN_CLOUD_TOKEN`, and `PROMPTRUN_CLOUD_URL`. For any other variable, use the Action below in your own job and set `env:` on that step.

## Official GitHub Action

Use the in-repo composite action [`actions/promptrun`](https://github.com/WizardsLabs/promptrun/tree/main/actions/promptrun) to run suites, upload reports, and fail the job from PromptRun’s exit code.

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

      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm

      - run: npm ci

      - name: PromptRun
        uses: WizardsLabs/promptrun/actions/promptrun@v1
        with:
          working-directory: .
          args: --tag smoke
          reporters: json junit markdown html
```

`@v1` follows the newest 1.x release and moves with each one. Pin an exact release (`@v1.1.1`) or a commit SHA if you want upgrades to be explicit.

### Inputs

| Input | Default | Description |
|-------|---------|-------------|
| `working-directory` | `.` | Directory with `promptrun.config.ts` / tests |
| `args` | _(empty)_ | Extra flags for `promptrun run` (e.g. `--tag smoke`) |
| `reporters` | _(config)_ | Space-separated reporters: `json`, `junit`, `markdown`, `html` |
| `version` | _(empty)_ | Install `@wizardslabs/promptrun@<version>` before running |
| `package-manager` | `npm` | `npm`, `pnpm`, `yarn`, or `bun` (only when `version` is set) |
| `results-path` | `.promptrun/results` | Results dir relative to `working-directory` |
| `upload-artifact` | `true` | Upload reports as a workflow artifact |
| `artifact-name` | `promptrun-reports` | Artifact name |

### Outputs

| Output | Description |
|--------|-------------|
| `exit-code` | `0` if passed / flaky; `1` if failed / error |
| `results-path` | Absolute path to the results directory |

The Action fails the step when `exit-code` is non-zero, and still uploads artifacts (`if: always()`).

### Install modes

1. **Already a dependency** (recommended) — install your app as usual; leave `version` empty. The Action finds `node_modules/.bin/promptrun`.
2. **Action installs PromptRun** — set `version: "1.1.1"` (or another published version) and optionally `package-manager: pnpm`. That runs `npm install -D @wizardslabs/promptrun@<version>` (or the equivalent for pnpm, yarn, or bun).

### Exit codes

| Code | Meaning |
|------|---------|
| `0` | All tests passed, or only flaky soft-fails (`passRate` met) |
| `1` | Failed or errored suite (`status` is `failed` / `error`) |

## Example consumer workflow

A complete workflow to copy into your app is [`examples/github-actions/promptrun.yml`](https://github.com/WizardsLabs/promptrun/blob/main/examples/github-actions/promptrun.yml). It installs your dependencies, runs your suites with the Action, uploads reports, and comments on pull requests.

This repository tests both composite actions from its own checkout in [`.github/workflows/actions-smoke.yml`](https://github.com/WizardsLabs/promptrun/blob/main/.github/workflows/actions-smoke.yml) (`uses: ./actions/promptrun` against `examples/support-bot`). That file is CI for the actions, not a template.

## Monorepo workflow (this repository)

The framework’s own CI (`.github/workflows/promptrun.yml`) builds the packages from source and runs:

- `pnpm check:telemetry` (`scripts/check-no-telemetry.mjs`) — no analytics SDKs
- `pnpm typecheck`
- `pnpm check:lean-deps` (`scripts/check-lean-deps.mjs`) — published packages stay on a small allow-list and CI logs a packed-tarball **install-size note**
- `pnpm test:unit` — core, reporters, and CLI unit tests
- `pnpm test:examples` — the `test` script of every package under `examples/`, one at a time, so a new example needs no workflow edit

Consumer CI should `npm install @wizardslabs/promptrun` (skip the Next.js visual runner). Mock-only example suites are the airgap path — see [Privacy & telemetry](./privacy) and [Lean install](./getting-started#lean-install--optional-packages).

Offline VCR fixtures: see [Record & replay](./record-replay.md) and `examples/record-replay`.

## Minimal consumer project (without the Action)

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

## Cost breakdown in reports

`costUsd` / `summary.totalCostUsd` is **app** spend (the target under test). Judge calls land in `judgeCostUsd` / `summary.totalJudgeCostUsd` so CI budgets are honest.

Markdown and HTML reporters print both buckets plus a combined total:

| Reporter | Where |
|----------|--------|
| `markdown` | `## Cost breakdown` table (App / Judge / Total) and per-case `app $… · judge $…` |
| `html` | App / Judge / Total cards and **App $** / **Judge $** columns |
| `json` | Raw `summary.totalCostUsd` + `summary.totalJudgeCostUsd` (and per-test `metrics`) |

Example artifact line:

```text
App $0.004000 · Judge $0.001200 · Total $0.005200
```

Budget (`budget.maxCostUsd`) counts **app + judge**. Prefer `provider: "mock"` on PR smoke so judge cost stays `$0` while you still exercise assertions.

See [Visual runner](./visual-runner) for the same split in the metrics panel, and [Judge & embeddings](./judge-embeddings) for live vs mock judges.

## PR comment reporter

Post a sticky Markdown summary (pass / fail / flaky / app vs judge cost) on the pull request after a run. Uses the GitHub CLI (`gh`) under the hood — **no PromptRun telemetry**.

### Permissions

The job needs `pull-requests: write` (in addition to the usual `contents: read`):

```yaml
permissions:
  contents: read
  pull-requests: write
```

### Official Action

Composite action: [`actions/promptrun-pr-comment`](https://github.com/WizardsLabs/promptrun/tree/main/actions/promptrun-pr-comment).

```yaml
name: PromptRun

on:
  pull_request:

permissions:
  contents: read
  pull-requests: write

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci

      - name: PromptRun
        uses: WizardsLabs/promptrun/actions/promptrun@v1
        with:
          reporters: json junit markdown

      - name: PromptRun PR comment
        if: github.event_name == 'pull_request'
        uses: WizardsLabs/promptrun/actions/promptrun-pr-comment@v1
        with:
          results-path: .promptrun/results
```

| Input | Default | Description |
|-------|---------|-------------|
| `results-path` | `.promptrun/results` | `latest.json` directory or a RunResult JSON file |
| `working-directory` | `.` | Base directory for relative paths |
| `dry-run` | `false` | Write the body to the job summary only (no API) |
| `title` | `PromptRun` | Comment heading |
| `github-token` | <code v-pre>${{ github.token }}</code> | Token with `pull-requests: write` |

On re-runs the Action **updates** the existing sticky comment (HTML marker `<!-- promptrun-report -->`) instead of spamming new ones.

### CLI (`gh`)

```bash
# After promptrun run wrote .promptrun/results/latest.json:
promptrun comment-pr --results .promptrun/results

# Offline preview (no GitHub call):
promptrun comment-pr --results .promptrun/results --dry-run --out comment.md
```

| Flag | Effect |
|------|--------|
| `--results <path>` | RunResult JSON or results dir (`latest.json`) |
| `--dry-run` | Print body; do not call GitHub |
| `--out <path>` | Also write the Markdown file |
| `--pr <n>` | PR number (auto-detected in Actions / `gh pr view`) |
| `--repo owner/name` | Override repository |
| `--no-update` | Always create a new comment |

### Offline example (CI)

[`examples/pr-comment`](https://github.com/WizardsLabs/promptrun/tree/main/examples/pr-comment) formats a fixture RunResult and exercises `comment-pr --dry-run` with no network:

```bash
pnpm --filter pr-comment test
```

For forks or jobs without write permission, set `dry-run: true` on the Action.

## Cloud upload (offline mock)

[`examples/cloud-upload`](https://github.com/WizardsLabs/promptrun/tree/main/examples/cloud-upload) starts a local mock ingest server and runs `promptrun upload` against a committed fixture — no real cloud, no curl:

```bash
pnpm --filter cloud-upload test
```

Guide: [Cloud upload](./cloud-upload).

## Baseline regression gate

Fail CI when the current run is worse than a saved `RunResult` — lower pass rate or higher spend (app + judge cost). Offline and local; no cloud required.

```bash
# After a green run, commit latest.json (or copy it) as your baseline:
cp .promptrun/results/latest.json .promptrun/results/baseline.json

promptrun run --baseline .promptrun/results/baseline.json
```

| Flag / config | Default | Meaning |
|---------------|---------|---------|
| `--baseline <path>` | — | Path to a previous RunResult JSON |
| `--max-pass-rate-drop <n>` | `0` (or `baseline.maxPassRateDrop`) | Allowed absolute drop in pass rate (0–1) |
| `--max-cost-increase <n>` | `0` (or `baseline.maxCostIncrease`) | Allowed relative cost increase (e.g. `0.1` = +10%) |

Pass rate = `passed / (total − skipped)`. Flaky, failed, and error cases all lower the rate. Cost = `totalCostUsd + totalJudgeCostUsd`.

Exit code `1` if the suite fails **or** the baseline gate reports a regression (missing/invalid baseline file also fails the gate).

### Example fixtures

[`examples/ci-baseline`](https://github.com/WizardsLabs/promptrun/tree/main/examples/ci-baseline) ships two RunResults and an offline checker:

```bash
pnpm --filter ci-baseline test
```

- `fixtures/baseline.json` — green reference
- `fixtures/current-regress.json` — intentional pass-rate + cost regression

In a workflow:

```yaml
- name: PromptRun with baseline gate
  uses: WizardsLabs/promptrun/actions/promptrun@v1
  with:
    working-directory: .
    args: --baseline .promptrun/results/baseline.json --max-cost-increase 0.1
```

## Python companion SDK (offline)

This repo’s main workflow also installs the companion package under `sdks/python` and runs its offline examples (`sample_suite.py`, `http_target_suite.py`). They use `mock_reply` + the mock judge — no API keys, no egress. See [Python companion SDK](./python-sdk).

```yaml
- uses: actions/setup-python@v5
  with:
    python-version: "3.12"
- name: Python companion SDK examples (offline)
  working-directory: sdks/python
  run: |
    python -m pip install -e .
    python -m promptrun run examples/sample_suite.py -o /tmp/py-sample.json
    python -m promptrun run examples/http_target_suite.py -o /tmp/py-http.json
```

## CI recommendations

| Topic | Recommendation |
|-------|----------------|
| Judge | Prefer `provider: "mock"` for PR smoke; live judge on nightly / release |
| Recordings | Commit fixtures under a non-ignored `recordDir`; always pass `--save-recordings` in CI to replay |
| Budget | Set `budget.maxCostUsd` when using paid models (covers app + judge) |
| Cost reports | Upload `markdown`/`html` artifacts; read App vs Judge before raising limits |
| Baseline | Commit a known-good RunResult; gate PRs with `--baseline` |
| PR comments | Grant `pull-requests: write`; use `promptrun-pr-comment` (or `--dry-run` on forks) |
| Tags | `promptrun run --tag smoke` on every PR; full suite on main |
| Reports | Keep `junit` for GitHub / Jenkins test reporting |
| Cloud | Gate `--record` on `PROMPTRUN_CLOUD_TOKEN` so forks don’t fail |
| Traces | Opt-in `--trace-file` only; never enable silent OTel push (see [Privacy](./privacy#opt-in-local-traces)) |
| Action | Pin the Action ref; use `args: --tag smoke` on PRs |
| pnpm | With `packageManager` in `package.json`, omit `version` on `pnpm/action-setup` (avoids dual-version errors) |

## Publishing the npm package

Merging to `main` publishes the npm package. [`.github/workflows/publish.yml`](https://github.com/WizardsLabs/promptrun/blob/main/.github/workflows/publish.yml) builds the package, runs the packed-install check, and publishes with npm trusted publishing (OIDC). The workflow can also be started with **Run workflow** (`workflow_dispatch`).

The job needs `id-token: write` so GitHub Actions can mint the OIDC token. It does not use `NPM_TOKEN` or `NODE_AUTH_TOKEN`. There is no GitHub environment on this job.

On npm, the package trusted publisher must match:

| Field | Value |
|-------|--------|
| Organization or user | `WizardsLabs` |
| Repository | `promptrun` |
| Workflow filename | `publish.yml` |
| Environment name | _(empty)_ |
| Allow npm publish | checked |
| Allow npm dist-tag | unchecked |

If `packages/promptrun/package.json` still has a version that is already on the registry, the workflow skips the publish and succeeds. Bump that version before merging a release. The first trusted-publisher run must succeed within two days of creating the npm configuration.

See [CLI & config](./cli-config) for upload modes and [Judge & embeddings](./judge-embeddings) for offline vs live judges.
