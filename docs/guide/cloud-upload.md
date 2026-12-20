# Cloud upload

Upload a saved **RunResult** JSON to [PromptRun Cloud](https://cloud.promptrun.dev), the hosted service, with the CLI — no hand-rolled `curl`.

```bash
promptrun upload results.json
promptrun upload .promptrun/results/latest.json
promptrun upload .promptrun/results   # uses latest.json in that directory
```

Tests still run **in your network**. Cloud is optional history / dashboards / gates. The OSS CLI never phones home; upload only runs when you pass `upload`, `run --record`, or set cloud env/config.

## Prefer `upload` over curl

Previously docs showed something like:

```bash
curl -X POST "$PROMPTRUN_CLOUD_URL/api/v1/runs?uploadMode=results-only" \
  -H "Authorization: Bearer $PROMPTRUN_CLOUD_TOKEN" \
  -H "Content-Type: application/json" \
  --data-binary @results.json
```

Use the helper instead — same endpoint, token resolution, `Sec-Fetch-Site: none`, and project metadata:

```bash
promptrun upload results.json \
  --token "$PROMPTRUN_CLOUD_TOKEN" \
  --upload-mode results-only \
  --project-id default
```

### Flags

| Flag | Meaning |
|------|---------|
| `<file>` | RunResult JSON **or** a results directory containing `latest.json` |
| `--endpoint <url>` | Cloud base URL (overrides `PROMPTRUN_CLOUD_URL` / `cloud.endpoint`) |
| `--token <token>` | Bearer token (overrides `PROMPTRUN_CLOUD_TOKEN` / `cloud.apiKey`) |
| `--upload-mode` | `results-only` (default) \| `full` \| `none` |
| `--project-id` | Cloud project id (default `default`) |

Exit `0` on success; `1` if the file is missing/invalid or the POST fails.

## Auth & URL

| Source | Purpose |
|--------|---------|
| `PROMPTRUN_CLOUD_TOKEN` | Bearer token (or `cloud.apiKey`) |
| `PROMPTRUN_CLOUD_URL` | Override `cloud.endpoint` |

The CLI reads those names from the environment and from a `.env` file in the working directory (the directory you run `promptrun` from). A variable already set in the shell is kept. `--token` and `--endpoint` win over both. `promptrun init` writes `.env.example` with the names commented out.

```bash
# .env
PROMPTRUN_CLOUD_URL=https://cloud.promptrun.dev
PROMPTRUN_CLOUD_TOKEN=<token from the Cloud dashboard>
```

```bash
promptrun run --record
promptrun upload results.json
```

For PromptRun Cloud, create the token after you log in at [cloud.promptrun.dev](https://cloud.promptrun.dev). The dashboard shows the secret once. Put it in `.env` as `PROMPTRUN_CLOUD_TOKEN`.

`PROMPTRUN_CLOUD_TOKEN` in the environment or in `.env` also uploads on `promptrun run` without `--record`, the same as exporting the variable. `cloud.enabled: true` uploads too.

The endpoint defaults to `https://cloud.promptrun.dev`. There is no default token: without one, nothing is uploaded and `promptrun upload` exits `1`.

Config (`promptrun.config.ts`):

```ts
cloud: {
  enabled: false,
  projectId: "default",
  endpoint: "https://cloud.promptrun.dev",
  upload: "results-only", // "none" | "results-only" | "full"
}
```

`promptrun upload` always attempts a POST (it is an explicit action). If config has `upload: "none"` and you omit `--upload-mode`, the CLI still uses `results-only`.

## `run --record` vs `upload`

| Command | When |
|---------|------|
| `promptrun run --record` | Upload the run that just finished |
| `promptrun upload <file>` | Upload a **saved** JSON (CI artifact, Python companion output, prior job) |

Both POST to `/api/v1/runs?uploadMode=…`. Modes:

| Mode | Behavior |
|------|----------|
| `results-only` | Summary / results payload (default) |
| `full` | Fuller run payload (when the cloud service accepts it) |
| `none` | Skip for `run`; for `upload`, only if you pass `--upload-mode none` |

## Local cloud

Point `PROMPTRUN_CLOUD_URL` (or `--endpoint`) and `PROMPTRUN_CLOUD_TOKEN` at another server, such as a local Cloud dev server, to upload there instead of `https://cloud.promptrun.dev`.

```bash
PROMPTRUN_CLOUD_URL=http://127.0.0.1:4320 PROMPTRUN_CLOUD_TOKEN=<dev token> \
  promptrun upload .promptrun/results/latest.json
```

## Offline mock (CI)

This repository ships `examples/cloud-upload/`: a tiny mock ingest server plus a committed fixture. CI runs it without the private cloud package:

```bash
pnpm --filter cloud-upload test
```

That script starts the mock on `127.0.0.1`, runs `promptrun upload`, and asserts the POST body. See [examples/cloud-upload/README.md](https://github.com/WizardsLabs/promptrun/blob/main/examples/cloud-upload/README.md).

## Python companion SDK

Emit RunResult JSON from the companion under `sdks/python`, then upload with the TypeScript CLI (or the same HTTP contract):

```bash
cd sdks/python
python -m promptrun run examples/sample_suite.py -o results.json
promptrun upload results.json   # PROMPTRUN_CLOUD_TOKEN set
```

## Privacy

Upload is **opt-in**. There is no analytics SDK and no silent egress from the framework. See [Privacy & telemetry](./privacy).
