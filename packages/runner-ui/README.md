# @promptrun/runner-ui

PromptRun visual local runner — a Cypress-open equivalent for LLM prompt tests.

Inspect suite/case trees, step through input → call → tools → response → assertions, review judge scores, and compare runs with token/cost/latency metrics.

## Requirements

- Node.js 20+
- Optional: PromptRun CLI engine listening on `http://127.0.0.1:4318`

## Setup

```bash
cd packages/runner-ui
npm install
```

Prefer `promptrun open` from a suite directory — it starts the engine and this UI together.

## Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Dev server at `http://127.0.0.1:4317` |
| `npm run serve` | Used by `promptrun open` (`next start` if built, else `next dev`) |
| `npm run build` | Production build |
| `npm start` | Serve the production build on port 4317 |

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `PROMPTRUN_ENGINE_URL` | `http://127.0.0.1:4318` | CLI engine API base URL |
| `NEXT_PUBLIC_DEMO` | unset | Force demo fixtures (`1`) |
| `PROMPTRUN_DEMO` | unset | Same as above (server-side) |

When the engine is unreachable, the UI auto-falls back to demo run data so the shell stays usable alone.

## Routes

| Path | Purpose |
| --- | --- |
| `/` | Main runner: suite tree, case timeline, metrics, watch indicator |
| `/compare` | Side-by-side comparison of two runs |
| `/api/health` | Engine probe + demo status |
| `/api/runs` | List runs (engine or demo) |
| `/api/runs/latest` | Latest run payload |
| `/api/runs/[id]` | Fetch a single run |

## Package

- Name: `@promptrun/runner-ui`
- Version: `1.0.0`
