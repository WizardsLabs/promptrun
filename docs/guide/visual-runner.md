# Visual runner

The visual runner (`@promptrun/runner-ui`) is a local Next.js app that inspects live engine runs — suite tree, timeline, assertions, metrics, and flaky repeats.

## Start it

Terminal 1 — engine API:

```bash
pnpm exec promptrun open
# default: http://127.0.0.1:4318
```

Terminal 2 — UI (from this monorepo):

```bash
pnpm --filter @promptrun/runner-ui dev
# default: http://127.0.0.1:4317
```

Point the UI at the engine with `PROMPTRUN_ENGINE_URL` if you change ports. When the engine is unreachable, the UI can fall back to **demo mode** (`NEXT_PUBLIC_DEMO` / `PROMPTRUN_DEMO`) with mock data.

## Panels

### Header

- PromptRun brand and watch indicator  
- Run status badge  
- Totals: passed / failed / flaky / pending, **app** cost, **judge** cost, combined Σ, latency  
- Link to **Compare**  
- Banner showing **demo** vs **live engine**

### Suite tree (sidebar)

- Search  
- Status filters and tag filters  
- Collapsible suites with status dots per case  

Use this to jump straight to a failing or flaky test.

### Case timeline

Step rail for the selected test:

`input` → `call` → `response` → `tool` → `assertion` → `metric`

- **Back / Forward** along timeline events  
- Assertion detail: score, expected / actual, criterion text  

Name your work with `step("…")` so this rail stays readable for long flows.

### Case metrics

Per-case breakdown (same fields as HTML/Markdown reporters):

| Label | Field | Meaning |
|-------|--------|---------|
| Tokens | `inputTokens` / `outputTokens` | Prompt + completion |
| App cost | `costUsd` | Target / model under test only |
| Judge cost | `judgeCostUsd` | Eval LLM (`toSatisfy`, grounded, …) |
| Total $ | `costUsd + judgeCostUsd` | What the run budget counts |
| Latency | `latencyMs` | Wall time for the case |

Useful when budgeting CI spend, spotting judge-heavy suites, or catching runaway tool loops. Compare view also shows **app Δ** and **judge Δ** between two runs.

### Repetitions

When `repetitions.length ≥ 2` (from per-test `{ repeat }`, `defaults.repeat`, or `--repeat`), the UI shows side-by-side repeat cards so you can see which iterations failed and why a case was marked **flaky**.

### Compare page (`/compare`)

Pick two runs and diff:

- Per-case status and cost  
- Regression count  

Use after a model or prompt change to spot new failures without reading raw JSON.

## API routes (UI)

| Route | Role |
|-------|------|
| `/` | Main runner |
| `/compare` | Side-by-side runs |
| `/api/health` | Health |
| `/api/runs` | Run list |
| `/api/runs/latest` | Latest result |
| `/api/runs/[id]` | One run |

## Tips for QA

- Run with `--repeat 3` (or higher) when investigating flakes; open the repetitions panel before changing prompts.  
- Filter the suite tree by tag (`smoke`) during triage.  
- Prefer timeline assertion detail over scrolling HTML reports for soft judge failures.
