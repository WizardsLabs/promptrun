# Record / replay example

Offline demo of PromptRun’s local VCR: `--save-recordings` loads and updates JSON fixtures under `fixtures/recordings/` (see [Record & replay](https://promptrunlanding.wizardslabs.com/docs#guide/record-replay)).

## Why not `.promptrun/recordings`?

The monorepo `.gitignore` ignores `.promptrun/`. This example sets `recordDir: "fixtures/recordings"` so fixtures can be committed and reused in CI.

## Run (replay)

```bash
pnpm install   # from repo root
pnpm build
pnpm --filter record-replay test
```

`test` always passes `--save-recordings` so the recorder loads `fixtures/recordings/run.json` and serves cached HTTP/provider responses. The HTTP suite has **no** `mockReply` and points at an unreachable URL — without fixtures the run fails.

## Regenerate fixtures

After changing prompts, URLs, or models:

```bash
pnpm --filter record-replay fixtures:generate
pnpm --filter record-replay test
```

Or capture live/mock traffic yourself:

```bash
pnpm --filter record-replay exec promptrun run --save-recordings
```

## Cloud `--record` vs local `--save-recordings`

| Flag | Effect |
|------|--------|
| `--save-recordings` | Local request/response cache under `recordDir` |
| `--record` | Upload `RunResult` to PromptRun Cloud |
