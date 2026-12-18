# promptrun (Python SDK)

Minimal Python SDK for writing prompt tests and emitting **RunResult 1.0.0** JSON compatible with PromptRun Cloud (`@promptrun/cloud`).

## Install

```bash
cd packages/python
pip install -e .
```

## Write tests

```python
from promptrun import assert_contains, assert_satisfy, assert_latency, case

@case
def test_greeting():
    out = "Hello, world"
    assert_contains(out, "Hello")
    return {"passed": True, "output": out, "latency_ms": 10}
```

Assertions:

- `assert_contains(text, substring_or_regex)`
- `assert_satisfy(output, predicate_or_criterion)` — callable predicate, or string criterion judged by a **mock judge** (no LLM required)
- `assert_latency(latency_ms, max_ms)`

## Run

```bash
python -m promptrun run examples/sample_suite.py -o results.json
# or: promptrun run examples/sample_suite.py
```

Writes `results.json` (RunResult schema 1.0.0). Upload to Cloud:

```bash
curl -s http://127.0.0.1:4320/api/v1/runs \
  -H "Authorization: Bearer promptrun_dev_token" \
  -H "Content-Type: application/json" \
  --data-binary @results.json
```

## Programmatic API

```python
from promptrun import RunBuilder, write_results

run = (
    RunBuilder(name="manual", project_id="default", model="gpt-4o-mini")
    .case("a", passed=True, latency_ms=100, cost_usd=0.001)
    .case("b", passed=False, latency_ms=200, error="mismatch")
    .build()
)
write_results(run, "results.json")
```
