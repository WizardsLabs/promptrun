# promptrun (Python companion SDK)

**Companion** (not primary): a thin Python SDK for writing prompt tests and emitting **RunResult 1.0.0** JSON compatible with PromptRun Cloud. The **primary** framework is the TypeScript package `@wizardslabs/promptrun` (`npm install @wizardslabs/promptrun`).

Companion checks: `target_http`, `expect` (`to_mention`, `to_be_faithful`, `to_call_tool`, `to_geval`), the older `assert_*` helpers, pytest discovery of `@case`, and an optional real judge (`judge="openai"`, fail closed). No telemetry; CI examples stay offline via `mock_reply` + mock judge. Not a second framework.

## Install

```bash
cd sdks/python
pip install -e .
```

## Write tests

```python
from promptrun import assert_contains, assert_satisfy, assert_latency, assert_cost, case

@case
def test_greeting():
    out = "Hello, world"
    assert_contains(out, "Hello")
    assert_cost(0.0001, max_usd=0.01)
    return {"passed": True, "output": out, "latency_ms": 10, "cost_usd": 0.0001}
```

Assertions:

- `assert_contains(text, substring_or_regex)`
- `assert_satisfy(output, predicate_or_criterion, judge=…)` — callable, mock judge (default), or optional `judge="openai"`
- `assert_latency(latency_ms_or_response, max_ms)`
- `assert_cost(cost_usd_or_response, max_usd)`
- `assert_tool(response_or_calls, name, args=None)` / `assert_not_tool(...)`

## HTTP target

```python
from promptrun import ToolCall, assert_tool, target_http

bot = target_http(
    "http://127.0.0.1:9/v1/chat",
    mock_reply=lambda p: "Paris",
    parse_tool_calls=lambda raw, text: [ToolCall(name="geo_lookup", arguments={"city": "Paris"})],
)
res = bot.ask("capital?")
assert_tool(res, "geo_lookup", {"city": "Paris"})
```

## Run

```bash
python -m promptrun run examples/sample_suite.py -o results.json
python -m promptrun run examples/http_target_suite.py -o results-http.json
python -m promptrun run examples/rag_suite.py -o results-rag.json
pytest examples/rag_suite.py
# or: promptrun run examples/sample_suite.py
```

Writes `results.json` (RunResult schema 1.0.0). Prefer the TypeScript CLI upload helper over curl:

```bash
promptrun upload results.json --endpoint http://127.0.0.1:4320 --token promptrun_dev_token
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

See the full guide: [Python companion SDK](https://promptrunlanding.wizardslabs.com/docs#guide/python-sdk).
