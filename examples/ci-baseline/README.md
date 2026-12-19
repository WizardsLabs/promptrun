# CI baseline regression gate

Offline example for **F3**: compare a fresh `RunResult` to a saved baseline and fail the job when pass rate drops or cost rises past thresholds.

## Fixtures

| File | Role |
|------|------|
| [`fixtures/baseline.json`](./fixtures/baseline.json) | Green reference run (2/2 passed, `$0.0002`) |
| [`fixtures/current-regress.json`](./fixtures/current-regress.json) | Intentional regression (1/2 passed, `$0.00055`) |

## Offline check (CI-safe)

No LLM calls — loads the two fixtures and asserts the gate:

```bash
pnpm --filter ci-baseline test
# or: node examples/ci-baseline/scripts/check-fixtures.mjs
```

Expected:

- baseline vs itself → **ok**
- `current-regress` vs baseline → **fails** (pass-rate + cost)
- same regress with loose thresholds → **ok**

## Live `promptrun run --baseline`

After building the monorepo:

```bash
cd examples/ci-baseline
pnpm exec promptrun run --baseline fixtures/baseline.json --reporters json
```

Config defaults live in `promptrun.config.ts` under `baseline.maxPassRateDrop` / `baseline.maxCostIncrease`. Override per run:

```bash
promptrun run --baseline fixtures/baseline.json \
  --max-pass-rate-drop 0 \
  --max-cost-increase 0.25
```

Exit code `1` when the suite fails **or** the baseline gate reports a regression.

See [CI guide — Baseline regression](https://promptrunlanding.wizardslabs.com/docs#guide/ci).
