# CLI & config

## Commands

```bash
promptrun init
promptrun run [--tag <tags...>] [--repeat <n>] [--matrix] [--concurrency <n>] [--cache] [--record]
              [--save-recordings] [--reporters <names...>]
              [--baseline <path>] [--max-pass-rate-drop <n>]
              [--max-cost-increase <n>]
              [--trace-file <path>] [--trace-format promptrun|otlp-json]
promptrun upload <results.json|results-dir>
                 [--endpoint <url>] [--token <token>]
                 [--upload-mode results-only|full|none] [--project-id <id>]
promptrun generate-tests <input.jsonl> -o <out.llm.ts>
                       [--suite <name>] [--style each|tests|jsonl]
                       [--target-name <name>] [--jsonl-path <rel>] [--force]
promptrun generate-tests --from-docs <dir> --out <dataset.jsonl> [--count <n>] [--force]
promptrun redteam init [--target <url>] [--mock] [--force]
promptrun redteam run [--plugins prompt-injection,pii,harmful] [--strategies basic,jailbreak]
promptrun redteam report
promptrun comment-pr [--results <path>] [--dry-run] [--out <path>]
                     [--pr <n>] [--repo owner/name] [--title <text>] [--no-update]
promptrun open [--port 4318] [--ui-port 4317] [--no-ui] [--no-browser]
```

### `promptrun init`

Copies packaged `templates/` into the cwd (safe to re-run; existing files are skipped):

- `promptrun.config.ts` — mock judge + reporters
- `tests/smoke.llm.ts` — tagged `smoke`
- `tests/rag.llm.ts` — tagged `rag`
- `tests/agent.llm.ts` — tagged `agent`

See [Getting started](./getting-started#scaffold-with-promptrun-init).

### `promptrun generate-tests`

Turns a `{question, context}` JSONL file into a `.llm.ts` suite (`test.each` or per-row `test()`). `--from-docs <dir> --out <dataset.jsonl>` writes that JSONL from local `.md` / `.txt` first. Local only — no playground, no LangChain/LlamaIndex imports. Generated rows need human review. See [Dataset generator](./dataset-generator.md) and `examples/dataset-generator/`.

### `promptrun run`

1. Load config  
2. Discover `.llm.ts` / `.llm.js` under `testDir`  
3. Run matching tests (tags, repeat, budget)  
4. Write reporters + `.promptrun/results/{runId}.json` and `latest.json`  
5. Optionally write `--trace-file` (local JSON only; off by default)  
6. Optionally compare to `--baseline` (pass-rate / cost gates)  
7. Optionally upload to cloud  

| Flag | Effect |
|------|--------|
| `--tag` | Only tests whose tags include any listed value (OR). Suite+test tags are unioned. Empty match → exit `1` + available-tag hint |
| `--repeat <n>` | Override `defaults.repeat` |
| `--matrix` | Run the suite once per `config.matrix.targets` entry and write `matrix.json`. See [Model matrix](./model-matrix) |
| `--concurrency <n>` | Run up to n tests at once inside a suite. See [Concurrency and cache](./concurrency-cache) |
| `--cache` | Reuse cached judge and provider/HTTP responses |
| `--reporters` | Comma-separated: `json`, `junit`, `markdown`, `html` |
| `--record` | Upload run to cloud (see below) |
| `--save-recordings` | Enable local VCR: load + save provider/HTTP/agent responses under `recordDir` (default `.promptrun/recordings`) — see [Record & replay](./record-replay.md) |
| `--baseline <path>` | Compare this run to a saved RunResult JSON; fail on regression |
| `--max-pass-rate-drop <n>` | Allowed absolute pass-rate drop vs baseline (`0`–`1`) |
| `--max-cost-increase <n>` | Allowed relative cost increase vs baseline (e.g. `0.1` = +10%) |
| `--trace-file <path>` | **Opt-in** local trace export (PromptRun or OTLP-ish JSON). No network; no global `TracerProvider` |
| `--trace-format` | `promptrun` (default) or `otlp-json` |


Exit codes: `failed` / `error` / baseline regression → `1`; `passed` / `flaky` / `skipped` → `0`.

See [CI — Baseline regression gate](./ci#baseline-regression-gate) and `examples/ci-baseline/`.

### `promptrun upload`

Upload a **saved** RunResult JSON to PromptRun Cloud (or a local mock). Prefer this over raw `curl`.

```bash
promptrun upload results.json
promptrun upload .promptrun/results          # uses latest.json
promptrun upload results.json --endpoint http://127.0.0.1:4320 --token promptrun_dev_token
```

| Flag | Effect |
|------|--------|
| `<file>` | RunResult JSON **or** results directory containing `latest.json` |
| `--endpoint <url>` | Cloud base URL |
| `--token <token>` | Bearer token |
| `--upload-mode` | `results-only` \| `full` \| `none` |
| `--project-id` | Cloud project id |

Exit `0` on success; `1` on missing/invalid file or HTTP failure. Full guide: [Cloud upload](./cloud-upload). Offline mock: `examples/cloud-upload/`.

### `promptrun comment-pr`

Formats a sticky Markdown PR comment (pass / fail / flaky / cost) from a saved `RunResult` and posts it with `gh`. Prefer the [PR comment Action](./ci#pr-comment-reporter) in GitHub Actions.

| Flag | Effect |
|------|--------|
| `--results <path>` | RunResult JSON file or results directory (`latest.json`) |
| `--dry-run` | Print the body; do not call GitHub (offline / CI mock) |
| `--out <path>` | Also write the Markdown body to a file |
| `--pr <n>` | Pull request number |
| `--repo owner/name` | Repository override |
| `--title <text>` | Comment heading (default `PromptRun`) |
| `--no-update` | Always create a new comment (skip sticky upsert) |

See `examples/pr-comment/` for an offline fixture check.

### `promptrun open`

Starts the engine HTTP API on `127.0.0.1` (default port **4318**) and, when `@promptrun/runner-ui` is available in the monorepo, spawns the visual runner (default **4317**). Prints the UI **health deep-link** (`http://127.0.0.1:4317/api/health`) and opens the browser once healthy — Cypress-open parity.

| Flag | Effect |
|------|--------|
| `--port <n>` | Engine API port (default `4318`) |
| `--ui-port <n>` | Runner-ui port (default `4317`) |
| `--no-ui` | Engine only; do not spawn runner-ui |
| `--no-browser` | Do not open a browser after UI health succeeds |
| `--no-watch` | Do not watch suite files / reload the catalog on change (watch is **on** by default) |

Engine routes:

| Route | Purpose |
|-------|---------|
| `GET /health` | Engine liveness + `watchMode` (also `/api/health`) |
| `GET /api/suites` | Discovered suites (catalog; `?reload=1` forces reload) |
| `GET /api/watch` | Watch status (generation, files, roots) |
| `POST /api/run` | Run all / filtered |
| `POST /api/run/:testId` | Run one test (404 if id unknown); broadcasts SSE while running |
| `GET /api/runs/latest` | Latest `RunResult` (includes `watchMode`) |
| `GET /api/events` | SSE timeline + `suites:reload` |

The visual runner proxies `POST /api/run/:testId` and `GET /api/events` same-origin so the browser can **Rerun** a case with live progress. See [Visual runner — Live single-case rerun](./visual-runner#live-single-case-rerun) and `pnpm --filter support-bot smoke:rerun`.

If the UI package cannot be resolved, the CLI prints the one-liner to start it manually (`pnpm --filter @promptrun/runner-ui serve` / `dev`). Cross-site state-changing requests with `Sec-Fetch-Site` other than `same-origin` or `none` are refused.

## `promptrun.config.ts`

```ts
import { defineConfig } from "@wizardslabs/promptrun";

export default defineConfig({
  testDir: "tests",
  resultsDir: ".promptrun/results",
  recordDir: ".promptrun/recordings",
  judge: {
    provider: "mock",
    votes: 1,
  },
  defaults: {
    timeoutMs: 30_000,
    passRate: 1,
    repeat: 1,
    // tags: ["smoke"],
  },
  budget: {
    maxCostUsd: 0.5,
  },
  baseline: {
    maxPassRateDrop: 0, // any drop vs --baseline fails
    maxCostIncrease: 0.1, // allow +10% spend
  },
  // Optional: custom / updated model prices (USD per 1M tokens), merged over PRICE_TABLE
  // prices: { "acme-xl": { prompt: 10, completion: 30 } },
  cloud: {
    enabled: false,
    projectId: "default",
    endpoint: "http://127.0.0.1:4320",
    upload: "results-only", // "none" | "results-only" | "full"
    // apiKey: "…"
  },
  reporters: ["json", "junit", "markdown", "html"],
  // Opt-in local traces (inactive unless file is set; prefer --trace-file)
  // trace: { file: ".promptrun/trace.json", format: "promptrun", maskPii: true },
  // plugins: ["./plugins/my-assert.ts"],
});
```

Config files: `promptrun.config.ts` | `.js` | `.mjs`. Use `defineConfig` so defaults merge correctly.

### Key fields

| Field | Default | Meaning |
|-------|---------|---------|
| `testDir` | `tests` | Discovery root |
| `resultsDir` | `.promptrun/results` | Run JSON + reporter outputs |
| `recordDir` | `.promptrun/recordings` | Local response cache |
| `defaults.timeoutMs` | `60000` | Per-test timeout budget |
| `defaults.repeat` | `1` | Repetitions |
| `defaults.passRate` | `1` | Fraction of repeats that must pass |
| `defaults.tags` | — | Default tag filter |
| `budget.maxCostUsd` | — | Skip remaining tests when exceeded |
| `baseline.maxPassRateDrop` | `0` | Allowed pass-rate drop when using `--baseline` |
| `baseline.maxCostIncrease` | `0` | Allowed relative cost increase vs baseline |
| `prices` | built-in `PRICE_TABLE` | USD / 1M token rates; overrides merge on top |
| `judge` | `{ provider: "mock", votes: 1 }` | Semantic judge. Live providers fail closed (`failOnFallback`, default true) |
| `matrix.targets` | — | Named targets for `promptrun run --matrix`. See [Model matrix](./model-matrix) |
| `reporters` | all four | Report formats |
| `trace.file` | — | Opt-in local trace path (CLI `--trace-file` wins) |
| `trace.format` | `@wizardslabs/promptrun` | `promptrun` \| `otlp-json` |
| `trace.maskPii` | `true` | Mask emails/phones/etc. in exported timeline |
| `cloud.upload` | `results-only` | Upload payload mode |

### Trace export (opt-in)

```bash
promptrun run --trace-file .promptrun/trace.json
promptrun run --trace-file .promptrun/trace.otlp.json --trace-format otlp-json
```

Nothing is written unless you pass `--trace-file` (or set `trace.file`). Export is a pure JSON transform of the run timeline — see [Privacy](./privacy#opt-in-local-traces) and [RunResult](/api/run-result#trace-export). Schema check: `examples/support-bot/scripts/validate-trace.mjs`.

### Custom model prices

```ts
export default defineConfig({
  prices: {
    "acme-xl": { prompt: 10, completion: 30 },
    "gpt-4o-mini": { prompt: 0.1, completion: 0.4 },
  },
});
```

Unknown model ids warn once and fall back to the `default` rate. Full details: [defineConfig](/api/define-config#custom-prices). Offline demo: `examples/support-bot/tests/custom-prices.llm.ts`.

## Cloud upload modes

Upload a **just-finished** run when **any** of these are true:

- CLI `--record`
- `cloud.enabled: true`
- `PROMPTRUN_CLOUD_TOKEN` is set

Upload a **saved** RunResult anytime with `promptrun upload <file>` (prefer this over curl). See [Cloud upload](./cloud-upload).

| Mode | Behavior |
|------|----------|
| `none` | Do not upload (for `run`; `upload` defaults to `results-only` unless you pass `--upload-mode none`) |
| `results-only` | Upload summary / results (default) |
| `full` | Upload fuller run payload |

Auth / URL env vars:

| Variable | Purpose |
|----------|---------|
| `PROMPTRUN_CLOUD_TOKEN` | Bearer token (also `NOMBRE_CLOUD_TOKEN` / `cloud.apiKey`) |
| `PROMPTRUN_CLOUD_URL` | Override `cloud.endpoint` |

`promptrun` loads a `.env` file from the working directory before it resolves these names. A variable already set in the shell is kept. On `promptrun upload`, `--token` and `--endpoint` win over the environment, `.env`, and `cloud.apiKey` / `cloud.endpoint`. `promptrun init` writes `.env.example` with both names commented out.

```bash
# .env  (project root — do not commit the token)
PROMPTRUN_CLOUD_URL=https://promptrun.wizardslabs.com
PROMPTRUN_CLOUD_TOKEN=<token copied once from the Cloud dashboard>
```

```bash
promptrun run --record
```

Default endpoint: `http://127.0.0.1:4320`. The OSS CLI POSTs to `/api/v1/runs?uploadMode=…` when the [cloud](https://github.com/WizardsLabs/promptrun-cloud) service is available. Offline mock: `examples/cloud-upload/`.

`--save-recordings` is **local** VCR caching (replay on hit, record on miss) — distinct from cloud `--record` / `upload`. Deep dive: [Record & replay](./record-replay.md).

## Reporters

Built-in writers (via `promptrun/reporters`):

| Name | File |
|------|------|
| `json` | `report.json` |
| `junit` | `junit.xml` |
| `markdown` | `report.md` |
| _(PR comment)_ | `formatPrComment` / `promptrun comment-pr` — sticky PR summary (not a file reporter) |
| `html` | `report.html` |

Register custom reporters with `registerReporter` from `promptrun`.
