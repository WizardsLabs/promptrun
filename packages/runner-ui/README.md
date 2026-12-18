# @promptrun/runner-ui

PromptRun visual local runner — a Cypress-open equivalent for LLM prompt tests.

Inspect suite/case trees, step through input → call → tools → response → assertions, **rerun a single case live** (SSE progress), review judge scores, and compare runs with token/cost/latency metrics.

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

### Demo compare (assertion diffs)

`run_demo_a` vs `run_demo_b` in `src/lib/mock-data.ts` are the offline example for H2 assertion diffs. Force demo mode and open Compare:

```bash
NEXT_PUBLIC_DEMO=1 pnpm dev
# open http://127.0.0.1:4317/compare
```

Expand a case row to see side-by-side expected/actual for each assert (regressions, fixed, still failing, score Δ).

```bash
pnpm test   # assertion-diff unit tests against the same fixtures
```

## Routes

| Path | Purpose |
| --- | --- |
| `/` | Main runner: suite tree, case timeline (tools + stream chunks), metrics, watch indicator |
| `/compare` | Side-by-side runs + expandable assertion diffs (failed expects highlighted) |
| `/api/health` | Engine probe + demo status + watchMode |
| `/api/events` | SSE proxy to engine (live timeline + `suites:reload`) |
| `/api/runs` | List runs (engine or demo) |
| `/api/runs/latest` | Latest run payload |
| `/api/runs/[id]` | Fetch a single run |
| `/api/run` | Proxy full-suite `POST` to the engine |
| `/api/run/[testId]` | Proxy single-case `POST` to the engine |

Live engine runs are adapted from core `RunResult.timeline` (`tool:call`, `tool:result`, `stream:chunk`, …) into the case step rail.

### Watch mode

When the engine is started with watch (default for `promptrun open`), the UI connects to `/api/events` and shows **watching** / **reloading** on file change. Demo mode does not open a live watch stream.

```bash
pnpm test   # includes suite-watch SSE parse tests
```

## Package

- Name: `@promptrun/runner-ui`
- Version: `1.0.0`
