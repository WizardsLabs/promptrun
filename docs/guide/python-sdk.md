# Python companion SDK

PromptRun’s **primary** surface is the TypeScript package `@wizardslabs/promptrun` (`npm install @wizardslabs/promptrun`): CLI, engine, reporters, and the visual runner in this repository. The Python package under [`sdks/python`](https://github.com/WizardsLabs/promptrun/tree/main/sdks/python) is a **companion** — a thin RunResult emitter for scripted cases and CI, not full parity with the TypeScript engine.

It emits **RunResult-compatible JSON** so the same reporters and cloud ingest path can consume TypeScript and Python suites. The companion covers the checks Python teams run: HTTP targeting, `expect`, faithfulness, tool calls, G-Eval, cost/latency, and pytest discovery of `@case`. It is not a second framework. Agent targets, the visual runner, and matrix runs stay on TypeScript.

Telemetry is **off**: the SDK does not phone home, and CI examples run fully offline with `mock_reply` / the mock judge.

## Install

```bash
cd sdks/python
pip install -e .
```

Zero runtime dependencies (stdlib only). Optional real judge uses `urllib` against an OpenAI-compatible endpoint when you opt in.

## Quick example

```python
from promptrun import assert_contains, assert_satisfy, assert_latency, assert_cost, case


@case
def test_greeting():
    out = "Hello, world"
    assert_contains(out, "Hello")
    assert_latency(10, max_ms=100)
    assert_cost(0.0001, max_usd=0.01)
    assert_satisfy(out, "Is a friendly greeting")  # mock judge by default
    return {"passed": True, "output": out, "latency_ms": 10, "cost_usd": 0.0001}
```

## HTTP target (`target_http`)

Mirrors TypeScript `target.http`. Pass `mock_reply` so suites stay offline when the URL is unreachable (CI path):

```python
from promptrun import ToolCall, assert_tool, target_http

bot = target_http(
    "http://127.0.0.1:9/v1/chat",
    input=lambda prompt: {"messages": [{"role": "user", "content": prompt}]},
    output=lambda raw: str(raw.get("reply") or ""),
    mock_reply=lambda prompt: "The capital of France is Paris.",
    parse_tool_calls=lambda raw, text: [
        ToolCall(name="geo_lookup", arguments={"city": "Paris"})
    ],
)

res = bot.ask("What is the capital of France?")
assert_tool(res, "geo_lookup", {"city": "Paris"})
```

`ask()` returns a `TargetResponse` with `text`, `latency_ms`, `cost_usd`, `tool_calls`, and token estimates.

## `expect` (companion checks)

```python
from promptrun import case, target_http, expect

bot = target_http(
    "http://127.0.0.1:8000/chat",
    mock_reply=lambda p: {
        "text": "Refunds in 30 days.",
        "contexts": ["Refunds are available within 30 days with a receipt."],
    },
)

@case
def test_refund():
    res = bot.ask("Can I return this?")
    expect(res).to_mention("refund")
    expect(res).to_be_faithful()
    expect(res).to_call_tool("lookup_order")
    expect(res).to_geval(criteria="Answer matches the refund policy", expected="30 days")
```

`mock_reply` may return a string or a dict with `text`, `contexts`, and `tool_calls`. Offline example: `sdks/python/examples/rag_suite.py`.

## Assertions

| Helper | Role |
|--------|------|
| `assert_contains(text, substring)` | Substring / regex check (accepts `TargetResponse`) |
| `assert_latency(ms_or_response, max_ms=…)` | Latency budget (`toBeWithinLatency`) |
| `assert_cost(usd_or_response, max_usd=…)` | Cost budget (`toCostLessThan`; strict `<` by default) |
| `assert_tool(response_or_calls, name, args=None)` | Tool was called (`toCallTool` / `toCallToolWith`) |
| `assert_not_tool(response_or_calls, name)` | Tool was not called |
| `assert_satisfy(text, criterion, judge=…)` | Callable predicate, or string criterion |

### Optional real judge

`assert_satisfy` defaults to a **mock judge** (token overlap — no network).

```python
assert_satisfy(out, "friendly greeting")                 # mock
assert_satisfy(out, "friendly greeting", judge="openai") # optional real judge
```

With `judge="openai"` (or `True`), the SDK calls an OpenAI-compatible chat completions API when `OPENAI_API_KEY` is set. A missing key or HTTP error **fails the check**. Pass `fallback_to_mock=True` on `openai_judge` only when you want the old mock fallback. CI stays on the default mock judge. You can also pass a custom `(output, criterion) -> bool`.

## Discovery

Cases can be:

- Functions decorated with `@case`
- Functions named `test_*`
- A module-level `CASES` dict or list

### pytest

```bash
pip install -e ".[dev]"
pytest examples/rag_suite.py
```

pytest collects `test_*` functions. The `promptrun` pytest plugin also collects `@case` functions whose names do not start with `test_`.

Upload the same RunResult the CLI writes:

```bash
python -m promptrun run examples/rag_suite.py -o results.json
promptrun upload results.json
```

Optional `RUN_META` attaches run metadata.

## CLI

```bash
python -m promptrun run examples/sample_suite.py -o results.json
python -m promptrun run examples/http_target_suite.py -o results-http.json
python -m promptrun run examples/rag_suite.py -o results-rag.json
python -m promptrun run examples/sample_suite.py -o results.json --upload-mode results-only
```

`--upload-mode` on the Python runner stamps metadata on the JSON (`results-only` | `full` | `none`). To **POST** that file to cloud, use the TypeScript CLI helper (no curl):

```bash
promptrun upload results.json --endpoint http://127.0.0.1:4320 --token promptrun_dev_token
```

See [Cloud upload](./cloud-upload) and the offline mock in `examples/cloud-upload/`.

## Examples (CI)

| Module | Focus |
|--------|--------|
| `sdks/python/examples/sample_suite.py` | contains / satisfy / latency / cost |
| `sdks/python/examples/http_target_suite.py` | `target_http` + `assert_tool` |
| `sdks/python/examples/rag_suite.py` | `expect`, faithfulness, tool call, G-Eval, offline `mock_reply` |

GitHub Actions installs `pip install -e ".[dev]"`, runs the three modules, and runs pytest. No API keys.

## Programmatic builder

```python
from promptrun import RunBuilder, write_results

result = (
    RunBuilder(name="smoke", project_id="default", model="mock")
    .case("greeting", passed=True, output="Hello", latency_ms=10, cost_usd=0.0001)
    .build()
)
write_results(result, "results.json")
```

## Shape notes

- Schema version `1.0.0` for cloud ingest  
- Dual snake_case / camelCase fields where needed  
- Oriented around a **case list**, not the nested TypeScript suite tree — still valid for upload and custom tooling  

For full agent/tool targeting, multi-turn `simulateUser`, and the visual runner, use the **primary** TypeScript packages. Use this companion when your test harness or data pipeline is already Python-first.
