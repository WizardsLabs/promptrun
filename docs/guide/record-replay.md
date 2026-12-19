# Record & replay

PromptRun can cache provider and HTTP responses on disk so suites stay **offline, cheap, and deterministic** — a local VCR for LLM tests. This is the cost-control path when you do not want every CI run to hit a live model.

## Quick start

```bash
# Capture responses into recordDir (creates/updates JSON fixtures)
pnpm exec promptrun run --save-recordings

# Same flag again: cache hits are replayed; misses are recorded
pnpm exec promptrun run --save-recordings
```

Default cache directory: `.promptrun/recordings/` (config: `recordDir`). The engine writes a single file per run batch named `run.json`.

Runnable example with **committed** fixtures: [`examples/record-replay`](https://github.com/WizardsLabs/promptrun/tree/main/examples/record-replay).

## How it works

1. Pass `--save-recordings` (CLI maps this to the engine `record` option).
2. On each `target.http` / `target.provider` / `target.agent` call, PromptRun hashes the request into a stable key.
3. **Hit** → return the cached response (typical latency ~1ms).
4. **Miss** → call the live endpoint or offline mock, then store the response.
5. At the end of the run, fixtures are flushed to `{recordDir}/run.json`.

PII in recorded responses is masked by default before write.

```
ask() ──► recording key
              │
        ┌─────┴─────┐
        │ cache hit? │
        └─────┬─────┘
         yes  │  no
          │   ▼
          │  live / mock
          │   │
          ▼   ▼
       TargetResponse ──► (miss) put + flush → run.json
```

## `--save-recordings` vs cloud `--record`

| Flag | What it does |
|------|----------------|
| `--save-recordings` | **Local** request/response cache under `recordDir` |
| `--record` | Upload the finished `RunResult` to PromptRun Cloud |

They are independent. You can replay locally without uploading, or upload without caching.

## Config

```ts
import { defineConfig } from "@wizardslabs/promptrun";

export default defineConfig({
  // Default is ".promptrun/recordings"
  recordDir: "fixtures/recordings",
});
```

Use a non-`.promptrun` path when you want fixtures **committed** (this repo’s `.gitignore` ignores `.promptrun/`). The record-replay example does exactly that.

## What gets keyed

| Target | Key material |
|--------|----------------|
| `http` | `url`, request body from `input()`, conversation `history` |
| `provider` | `model`, `messages`, `AskOptions` |
| `agent` | agent flag, user content, tool round |

Change any of those and you get a new key (cache miss). Keep prompts, models, and URLs stable when you rely on fixtures.

`target.fn` does **not** go through the recorder — it is already in-process and deterministic.

## Commit-friendly fixtures

Recommended workflow for CI:

1. Point `recordDir` at something like `fixtures/recordings`.
2. Run once with `--save-recordings` against a mock or a one-time live capture.
3. Commit `fixtures/recordings/run.json`.
4. In CI, always run with `--save-recordings` so the recorder **loads** that file and replays hits.

Without `--save-recordings`, the recorder is disabled: existing fixtures are ignored and every call goes live/mock.

Fixture entry shape:

```json
{
  "<sha256-key>": {
    "key": "<sha256-key>",
    "request": { "...": "echo of the request payload" },
    "response": { "reply": "cached assistant text", "mock": true },
    "recordedAt": "2026-01-01T00:00:00.000Z"
  }
}
```

For HTTP targets, `response` should be the JSON your `output()` mapper understands. For provider targets, use `{ text, toolCalls?, usage? }`.

## Verify replay locally

From the monorepo:

```bash
pnpm build
pnpm --filter record-replay fixtures:generate   # optional refresh
pnpm --filter record-replay test                # promptrun run --save-recordings
```

The HTTP tests in that example use an unreachable URL and **no** `mockReply`. If fixtures are missing or the flag is omitted, those tests fail — proof that replay (not a live server) is serving answers.

## Tips

- Prefer deterministic asserts (`toContain`, `toMention`, schema) on replayed text; keep live judges for optional nightly jobs.
- Regenerate fixtures when you intentionally change prompts or models (`fixtures:generate` in the example, or a fresh `--save-recordings` capture).
- Do not commit secrets inside request echoes — prefer mocks or redact before commit.
- Latency asserts should allow ~1ms cache hits (the example uses `toBeWithinLatency(50)`).

## See also

- [CLI & config](./cli-config.md) — flag and `recordDir` reference
- [Targets](./targets.md) — HTTP / provider / agent surfaces that participate in recording
- [CI](./ci.md) — run examples offline in GitHub Actions
