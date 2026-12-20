---
title: Cloud
description: PromptRun Cloud is the optional hosted service for run history, dashboards, and release gates. Suites still run in your network.
---

# Cloud

PromptRun Cloud is optional. Suites still run in your network. Cloud stores `RunResult` uploads you send. It does not call your app.

## PromptRun Cloud

[PromptRun Cloud](https://cloud.promptrun.dev) is the hosted service operated by [WizardsLabs](https://wizardslabs.com). It keeps run history, dashboards, and release gates. It is not a self-hosted product. Free is 0 USD, Pro is 19 USD a month, and Team is 79 USD a month — the same list as the landing.

Upload is opt-in. The framework has no analytics SDK and does not phone home. Nothing is uploaded unless you pass `--record`, run `promptrun upload`, set `cloud.enabled: true`, or set `PROMPTRUN_CLOUD_TOKEN`.

## Sign in and save a token

The Cloud login page is only the account form. After you log in, open **Tokens** (an account with no tokens lands there).

1. Create a token and copy the secret once. A later visit shows the name and prefix only.
2. Put these lines in `.env` in the directory you run `promptrun` from:

```bash
PROMPTRUN_CLOUD_URL=https://cloud.promptrun.dev
PROMPTRUN_CLOUD_TOKEN=<the token you copied>
```

The CLI reads `PROMPTRUN_CLOUD_TOKEN` and `PROMPTRUN_CLOUD_URL` from that file, and from the environment when the variable is already set. `--token` and `--endpoint` on `promptrun upload` win over both. `promptrun init` writes `.env.example` with the names commented out.

```bash
promptrun run --record
```

A `PROMPTRUN_CLOUD_TOKEN` in `.env` or the environment also uploads on `promptrun run` without `--record`.

## Send a run

`promptrun run --record` uploads the run that just finished. `promptrun upload` uploads a saved JSON file (a CI artifact, Python companion output, or an earlier job). Prefer `promptrun upload` over a hand-rolled `curl`.

```bash
promptrun run --record
promptrun upload results.json
promptrun upload .promptrun/results/latest.json
promptrun upload .promptrun/results
```

A directory argument uses `latest.json` in that directory.

| Flag | Meaning |
| --- | --- |
| `<file>` | `RunResult` JSON, or a results directory that contains `latest.json` |
| `--endpoint <url>` | Cloud base URL. Overrides `PROMPTRUN_CLOUD_URL` from the environment or `.env`, and `cloud.endpoint`. |
| `--token <token>` | Bearer token. Overrides `PROMPTRUN_CLOUD_TOKEN` from the environment or `.env`, and `cloud.apiKey`. |
| `--upload-mode` | `results-only` (default), `full`, or `none` |
| `--project-id` | Cloud project id. Default `default`. |

Exit `0` on success. Exit `1` if the file is missing or invalid, or if the POST fails.

Both commands POST to `/api/v1/runs?uploadMode=…` on the base URL you set.

| Mode | Behavior |
| --- | --- |
| `results-only` | Summary and results payload. Default. |
| `full` | A fuller run payload, when Cloud accepts it. |
| `none` | Skip for `promptrun run`. For `promptrun upload`, only if you pass `--upload-mode none`. |

| Variable | Purpose |
| --- | --- |
| `PROMPTRUN_CLOUD_TOKEN` | Bearer token. Read from the environment or from `.env` in the working directory. `cloud.apiKey` is the config field. The CLI also reads `NOMBRE_CLOUD_TOKEN`. |
| `PROMPTRUN_CLOUD_URL` | Cloud base URL. Read from the environment or from `.env`. Overrides `cloud.endpoint`. |

Set those to the base URL and token issued for your Cloud account. Do not point a real upload at the local default below.

The documented config shape is:

```ts
cloud: {
  enabled: false,
  projectId: "default",
  endpoint: "http://127.0.0.1:4320",
  upload: "results-only", // "none" | "results-only" | "full"
}
```

When the URL and token are unset, the CLI default is endpoint `http://127.0.0.1:4320` and token `promptrun_dev_token`. That pair is the offline mock in `examples/cloud-upload`, not PromptRun Cloud. `promptrun upload` always attempts a POST. If config says `upload: "none"` and you omit `--upload-mode`, the CLI still uses `results-only`.

The framework repo checks the mock in CI with `pnpm --filter cloud-upload test`. The full contract, including the saved-file flow from the Python companion, is the [Cloud upload](/guide/cloud-upload) guide.
