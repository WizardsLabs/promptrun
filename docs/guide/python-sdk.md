# Python SDK

The `promptrun` Python package emits **RunResult-compatible JSON** so the same reporters and cloud ingest path can consume TypeScript and Python suites. It is a thinner API than `@promptrun/core` — enough for scripted cases and CI.

## Install

```bash
cd packages/python
pip install -e .
```

## Quick example

```python
from promptrun import assert_contains, assert_satisfy, assert_latency, case


@case
def test_greeting():
    out = "Hello, world"
    assert_contains(out, "Hello")
    assert_latency(10, max_ms=100)
    assert_satisfy(out, "Is a friendly greeting")
    return {"passed": True, "output": out, "latency_ms": 10}
```

## Assertions

| Helper | Role |
|--------|------|
| `assert_contains(text, substring)` | Substring check |
| `assert_latency(latency_ms, max_ms=…)` | Latency budget |
| `assert_satisfy(text, criterion)` | Callable or string mock-judge |

## Discovery

Cases can be:

- Functions decorated with `@case`
- Functions named `test_*`
- A module-level `CASES` dict or list  

Optional `RUN_META` attaches run metadata.

## CLI

```bash
python -m promptrun run examples/sample_suite.py -o results.json
python -m promptrun run examples/sample_suite.py -o results.json --upload-mode results-only
```

`--upload-mode` on the Python runner stamps metadata on the JSON (`results-only` | `full` | `none`). To **POST** that file to cloud, use the TypeScript CLI helper (no curl):

```bash
promptrun upload results.json --endpoint http://127.0.0.1:4320 --token promptrun_dev_token
```

See [Cloud upload](./cloud-upload) and the offline mock in `examples/cloud-upload/`.

## Programmatic builder

```python
from promptrun import RunBuilder, write_results

result = (
    RunBuilder(suite="smoke")
    .case(title="greeting", passed=True, output="Hello")
    .build()
)
write_results(result, "results.json")
```

## Shape notes

- Schema version `1.0.0` for cloud ingest  
- Dual snake_case / camelCase fields where needed  
- Oriented around a **case list**, not the nested TypeScript suite tree — still valid for upload and custom tooling  

For full agent/tool targeting, multi-turn `simulateUser`, and the visual runner, use the TypeScript packages. Use Python when your test harness or data pipeline is already Python-first.
