# Visual runner

The visual runner (`@promptrun/runner-ui`) is a local Next.js app that inspects live engine runs — suite tree, timeline, assertions, metrics, flaky repeats, and **live single-case rerun** with SSE progress. It is **optional**: headless CI installs core + cli + reporters only and never needs this Next.js stack (see [Lean install](./getting-started#lean-install--optional-packages)).

## Start it

One command (Cypress-open parity) starts the engine API and the UI:

```bash
pnpm exec promptrun open
# engine: http://127.0.0.1:4318/health
# UI:     http://127.0.0.1:4317
# health: http://127.0.0.1:4317/api/health
```

When the UI is healthy, PromptRun prints the **health deep-link** (`/api/health`) and opens the runner in your browser. Use `--no-browser` to skip the browser, or `--no-ui` for the engine API only. Suite **watch mode is on by default** (`--no-watch` to disable).

Point the UI at a custom engine port with `PROMPTRUN_ENGINE_URL` (set automatically by `promptrun open`). When the engine is unreachable, the UI can fall back to **demo mode** (`NEXT_PUBLIC_DEMO` / `PROMPTRUN_DEMO`) with mock data — **Rerun is disabled** in demo mode.

Manual two-process flow (optional):

```bash
pnpm exec promptrun open --no-ui   # engine only
pnpm --filter @promptrun/runner-ui serve
# or: pnpm --filter @promptrun/runner-ui dev
```

## Panels

### Header

- PromptRun brand and watch indicator  
- Run status badge  
- Totals: passed / failed / flaky / pending, **app** cost, **judge** cost, combined Σ, latency  
- Link to **Compare**  
- Link to **Matrix** (`/matrix`) — case × target grid from `matrix.json` after `promptrun run --matrix`  
- Banner showing **demo** vs **live engine** (and a short “suites reloaded” flash after watch events)

### Watch mode (suite reload)

With `promptrun open` (default), the engine watches `testDir` for `*.llm.ts` / `*.llm.js` (and `promptrun.config.*`). On change it:

1. Rediscovers files and **cache-busts** ESM imports so the suite registry is fresh  
2. Emits a `suites:reload` event on `GET /api/events` (SSE)  
3. Exposes generation / counts on `GET /health` and `GET /api/watch`  

The visual runner subscribes via same-origin `/api/events` (proxied to the engine). The header watch pill flips to **reloading**, then back to **watching**, and the banner notes that you should re-run to refresh case results. Use `--no-watch` when you want a frozen catalog.

#### Smoke workflow (support-bot)

```bash
cd examples/support-bot
pnpm exec promptrun open --no-browser
# → engine http://127.0.0.1:4318/health  (watchMode: true)
# → UI     http://127.0.0.1:4317

# In another terminal — touch a suite file:
echo "" >> tests/api-surface.llm.ts

# Engine logs: Watch: reloaded suites (gen N, …)
# curl http://127.0.0.1:4318/api/watch   → generation bumped
# UI watch indicator flashes "reloading"
```

Offline / CI coverage: CLI vitest (`open` watch + SSE) and runner-ui unit tests for `suites:reload` parsing (`pnpm --filter @promptrun/cli test`, `pnpm --filter @promptrun/runner-ui test`).

### Suite tree (sidebar)

- Search  
- Status filters and tag filters  
- Collapsible suites with status dots per case  

Use this to jump straight to a failing or flaky test.

### Case timeline

Step rail for the selected test. The UI adapts the engine `RunResult.timeline` into first-class rail steps:

| Engine event | Rail type | When |
|--------------|-----------|------|
| `ask` | `input` | Multimodal / recorded ask |
| `step` | `call` | `step("…")` wrappers |
| `stream:chunk` | `stream` | Streaming HTTP/provider deltas |
| `tool:call` | `tool` | Tool invocation (name + arguments) |
| `tool:result` | `tool` | Tool execution result |
| `assert` | `assertion` | Expect results |
| *(synthetic)* | `metric` | Tokens / cost / latency |

Typical rail order:

`input` → `call` → `stream` → `tool` → `response` → `assertion` → `metric`

**Streaming:** each delta is a `stream:chunk` event (`index`, `offsetMs`, `delta`, `textLength`). Pair with `toHaveTTFTBelow` / `toStreamMonotonically` — see [`examples/streaming-chat`](https://github.com/WizardsLabs/promptrun/tree/main/examples/streaming-chat/) (`tests/stream-timeline.llm.ts` asserts chunks on the live timeline).

**Tools:** agent / `mockTools` / HTTP tool execution emit `tool:call` then `tool:result` (name, arguments, result). Offline coverage: [`examples/agent-tools`](https://github.com/WizardsLabs/promptrun/tree/main/examples/agent-tools/) (`tests/tool-timeline.llm.ts`).

- **Rerun** — re-executes only the selected case via `POST /api/run/:testId`
- **Save as test** — export the case timeline as a stub `.llm.ts` download (see below)  
- **Back / Forward** along timeline events  
- Assertion detail: score, expected / actual, criterion text  

Name your work with `step("…")` so this rail stays readable for long flows.

### Save conversation as test (export)

Turn a inspected timeline into a starting point for a real suite file — Cypress-style “save as test”, offline, with **no telemetry**.

1. Open the runner (`promptrun open` or demo mode below).  
2. Select a case in the suite tree.  
3. In the case timeline header, click **Save as test**.  
4. Browser downloads `exported-<case-id>.llm.ts` — a `suite` / `test` / `target.fn` stub whose `REPLAY` array is rebuilt from `input` → `tool` → `response` steps, plus mapped `expect(…).toCallTool` / `toSatisfy` hints from assertions.  
5. Move the file under your project `tests/`, replace the canned `target.fn` with your HTTP / agent / provider target, tighten expects, then run:

```bash
pnpm exec promptrun run --grep "issues refund for eligible order"
```

#### Documented example (demo fixtures)

With the engine unreachable — or `NEXT_PUBLIC_DEMO=1` — open the refund happy path and export it:

```bash
cd packages/runner-ui
NEXT_PUBLIC_DEMO=1 pnpm dev
# → http://127.0.0.1:4317
# Select billing → “issues refund for eligible order” → Save as test
```

That demo case (`billing.refund.happy` in `packages/runner-ui/src/lib/mock-data.ts`) is the export source: user refund prompt, `lookup_order` + `create_refund` tools, assistant confirmation, and tool/judge asserts.

Committed runnable copy of the downloaded stub (offline `target.fn` replay):

[`examples/support-bot/tests/exported-from-runner.llm.ts`](https://github.com/WizardsLabs/promptrun/blob/main/examples/support-bot/tests/exported-from-runner.llm.ts)

```bash
pnpm --filter support-bot test   # includes the exported stub in CI
pnpm --filter @promptrun/runner-ui test
# → export-llm-stub.test.ts asserts stub source shape from DEMO_RUN_A
```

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
- Case regression count (status worse than baseline)  
- **Assertion delta** — count of expects that **regressed** (passed in B → failed in A), plus fixed / still-failing totals  
- Expandable **side-by-side assertion diffs** per case: expected / actual, score, criterion, and explanation for each named assert  

Failed asserts are highlighted (rose) so you can see *which* expect broke after a prompt or model change, not only that the case flipped status.

#### Demo fixtures (offline)

With the engine unreachable — or `NEXT_PUBLIC_DEMO=1` — the UI serves `run_demo_a` (current) and `run_demo_b` (baseline) from `packages/runner-ui/src/lib/mock-data.ts`. Open:

```bash
cd packages/runner-ui
NEXT_PUBLIC_DEMO=1 pnpm dev
# → http://127.0.0.1:4317/compare
```

The demo pair is the runnable example for assertion diffs: billing policy asserts regress, support tone fails vs baseline, RAG citation asserts fail, and the happy-path judge score shows a small **score Δ**.

Unit coverage for the same fixtures: `pnpm --filter @promptrun/runner-ui test` (runs in CI).

## API routes (UI)

| Route | Role |
|-------|------|
| `/` | Main runner |
| `/compare` | Side-by-side runs |
| `/api/health` | Health (engine probe + demo status + watchMode) |
| `/api/events` | SSE proxy to engine (timeline + `suites:reload`) |
| `/api/runs` | Run list |
| `/api/runs/latest` | Latest result |
| `/api/runs/[id]` | One run |
| `/api/run` | Full-suite rerun proxy |
| `/api/run/[testId]` | Single-case rerun proxy |


## Live single-case rerun

### UI workflow (QA)

1. From a suite directory: `pnpm exec promptrun open`  
2. Confirm the banner says **Live engine** (not Demo data) and health is OK  
3. Pick a failing/flaky case in the suite tree  
4. Click **Rerun** — the case status flips to **running**  
5. Watch the **live progress** strip for SSE events (`test:start` → steps/asserts → `test:end`)  
6. When the POST returns, the case timeline and suite totals refresh in place (siblings kept)

Rerun is refused in demo mode and while another rerun is in flight. Cross-site browser posts to the engine are blocked (`Sec-Fetch-Site`); the UI always proxies through same-origin `/api/run/:testId`.

### Curl / script smoke

```bash
# Terminal A — engine only
pnpm exec promptrun open --no-ui --no-browser

# Terminal B — watch progress
curl -N http://127.0.0.1:4318/api/events

# Terminal C — known support-bot case (or pick an id from /api/suites)
curl -s -X POST "http://127.0.0.1:4318/api/run/<testId>" -H 'content-type: application/json' -d '{}'
```

Automated offline smoke (CI-friendly, mock judge, localhost only):

```bash
pnpm --filter support-bot smoke:rerun
```

This starts the engine against `examples/support-bot`, connects SSE, POSTs a known case, asserts progress events + a matching `RunResult`, then exits. Playwright browser smoke is optional later.

## Tips for QA

- Run with `--repeat 3` (or higher) when investigating flakes; open the repetitions panel before changing prompts.  
- Filter the suite tree by tag (`smoke`) during triage.  
- Prefer timeline assertion detail over scrolling HTML reports for soft judge failures.  
- Use **Rerun** on one case instead of re-running the whole suite when iterating on a single prompt or assert.  
- Keep `smoke:rerun` green in CI — it is the offline contract for live rerun + SSE.  
- Poll `http://127.0.0.1:4317/api/health` after `promptrun open` to confirm live engine connectivity before triage.  
- Keep watch on while editing suites; after the reload flash, re-run the case (or `POST /api/run`) so timelines match the new source.  
- For tool/stream failures, step through `tool` / `stream` rail entries — they mirror engine events, not only the final `TargetResponse`.
