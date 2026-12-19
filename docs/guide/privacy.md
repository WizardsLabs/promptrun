# Privacy & telemetry

PromptRun does **not** phone home. There is no usage analytics SDK, no opt-out telemetry, and no silent network egress from the framework itself.

## Guarantees

| Behavior | PromptRun |
|----------|-----------|
| Telemetry / analytics at import or CLI start | **None** |
| Opt-out “anonymous usage” flags | **None** (nothing to disable) |
| Global OpenTelemetry / tracer hijack | **Never** — no global `TracerProvider` registration |
| Trace export | **Opt-in only** — `--trace-file` / `trace.file` writes a **local** JSON file; no OTLP push, no SDK |
| Visual runner (`promptrun open`) | Sets `NEXT_TELEMETRY_DISABLED=1` for the Next.js child |
| Docs site search | Local VitePress search only (no Algolia / third-party analytics) |

CI also runs a [banned-SDK grep](https://github.com/WizardsLabs/promptrun/blob/main/scripts/check-no-telemetry.mjs) so unexpected analytics packages cannot land unnoticed.

## Opt-in local traces

PromptRun records a run **timeline** in memory and in `.promptrun/results/*.json`. Exporting that timeline as a dedicated **trace file** is separate and **off by default**:

```bash
promptrun run --trace-file .promptrun/trace.json
promptrun run --trace-file .promptrun/trace.otlp.json --trace-format otlp-json
```

| Guarantee | Detail |
|-----------|--------|
| Opt-in | No file is written unless `--trace-file` or `trace.file` is set |
| Local only | File write to the path you pass — **no** network exporter |
| No global OTel | Never calls `registerGlobal` / never installs a `TracerProvider` |
| PII | Timeline strings are masked by default (`trace.maskPii`, default `true`) |

Formats: `promptrun` (timeline envelope) or `otlp-json` (OTLP-**shaped** JSON for tools that ingest files). Live push to Langfuse/Phoenix is intentionally deferred.

Offline schema check used in CI: `examples/support-bot/scripts/validate-trace.mjs` via `pnpm --filter support-bot test:trace`.

## What *does* leave your machine

Only traffic **you** configure:

1. **Targets** — HTTP/provider/agent calls to *your* app or model endpoint.
2. **Judge / embeddings** — when you set a live judge or embedding provider (not `mock`).
3. **Optional cloud upload** — `promptrun run --record` with an explicit cloud URL/token.

Trace files do **not** leave the machine unless you copy or upload them yourself.

If targets/judge/cloud are unset, a suite with `judge: { provider: "mock" }` and target `mockReply` / in-process `target.fn` stays offline.

## Airgap / mock-only CI

The monorepo CI path is the airgap example: examples run with mock judges and local fixtures — no API keys, no cloud token required.

```bash
# From the repo root (same path CI uses for examples)
pnpm --filter support-bot test
pnpm --filter record-replay test   # replay from committed fixtures
```

Typical offline config:

```ts
import { defineConfig } from "@wizardslabs/promptrun";

export default defineConfig({
  testDir: "tests",
  judge: { provider: "mock", votes: 1 },
  reporters: ["json", "junit"],
});
```

Omit `PROMPTRUN_CLOUD_TOKEN` and `--record` unless you intentionally upload results. The CLI loads `.env` from the working directory, so a `PROMPTRUN_CLOUD_TOKEN` in that file counts as set and uploads on `promptrun run`.

## Related

- [Getting started](./getting-started) — first offline suite, lean install, troubleshooting
- [Record & replay](./record-replay) — fixture traffic without live providers
- [CI & GitHub Action](./ci) — headless runs, lean-deps check, optional cloud upload
- [How it works](./how-it-works) — pipeline overview
