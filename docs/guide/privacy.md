# Privacy & telemetry

PromptRun does **not** phone home. There is no usage analytics SDK, no opt-out telemetry, and no silent network egress from the framework itself.

## Guarantees

| Behavior | PromptRun |
|----------|-----------|
| Telemetry / analytics at import or CLI start | **None** |
| Opt-out “anonymous usage” flags | **None** (nothing to disable) |
| Global OpenTelemetry / tracer hijack | **Never** — no global `TracerProvider` registration |
| Visual runner (`promptrun open`) | Sets `NEXT_TELEMETRY_DISABLED=1` for the Next.js child |
| Docs site search | Local VitePress search only (no Algolia / third-party analytics) |

CI also runs a [banned-SDK grep](https://github.com/WizardsLabs/promptrun/blob/main/scripts/check-no-telemetry.mjs) so unexpected analytics packages cannot land unnoticed.

## What *does* leave your machine

Only traffic **you** configure:

1. **Targets** — HTTP/provider/agent calls to *your* app or model endpoint.
2. **Judge / embeddings** — when you set a live judge or embedding provider (not `mock`).
3. **Optional cloud upload** — `promptrun run --record` with an explicit cloud URL/token.

If those are unset, a suite with `judge: { provider: "mock" }` and target `mockReply` / in-process `target.fn` stays offline.

## Airgap / mock-only CI

The monorepo CI path is the airgap example: examples run with mock judges and local fixtures — no API keys, no cloud token required.

```bash
# From the repo root (same path CI uses for examples)
pnpm --filter support-bot test
pnpm --filter record-replay test   # replay from committed fixtures
```

Typical offline config:

```ts
import { defineConfig } from "@promptrun/core";

export default defineConfig({
  testDir: "tests",
  judge: { provider: "mock", votes: 1 },
  reporters: ["json", "junit"],
});
```

Omit `PROMPTRUN_CLOUD_TOKEN` / `--record` unless you intentionally upload results.

## Related

- [Getting started](./getting-started) — first offline suite
- [Record & replay](./record-replay) — fixture traffic without live providers
- [CI & GitHub Action](./ci) — headless runs and optional cloud upload
- [How it works](./how-it-works) — pipeline overview
