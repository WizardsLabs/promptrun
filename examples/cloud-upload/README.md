# Cloud upload example

Offline demo of **`promptrun upload <results.json>`** against a **local mock** of PromptRun Cloud ingest. No curl, no real cloud, no telemetry.

## What it does

1. Validates the committed `fixtures/sample-run.json` as a `RunResult` `1.0.0` payload  
2. Starts `scripts/mock-cloud-server.mjs` on `127.0.0.1` (ephemeral port)  
3. Runs:

```bash
promptrun upload fixtures/sample-run.json \
  --endpoint http://127.0.0.1:<port> \
  --token promptrun_dev_token \
  --upload-mode results-only \
  --project-id cloud-upload-example
```

4. Asserts the mock received one authenticated `POST /api/v1/runs?uploadMode=results-only`

## Run

From the monorepo root (after `pnpm build`):

```bash
pnpm --filter cloud-upload test
```

Or from this folder:

```bash
node scripts/check-upload.mjs
```

## Against real local cloud

If you have [`promptrun-cloud`](https://github.com/WizardsLabs/promptrun-cloud) running on `:4320`:

```bash
promptrun upload fixtures/sample-run.json \
  --endpoint http://127.0.0.1:4320 \
  --token promptrun_dev_token
```

Same auth/URL names as `promptrun run --record`: `PROMPTRUN_CLOUD_URL` and `PROMPTRUN_CLOUD_TOKEN`, from the environment or from `.env` in the working directory. `--token` and `--endpoint` win over both.

See the [Cloud upload guide](https://promptrunlanding.wizardslabs.com/docs#guide/cloud-upload).
