"""Example PromptRun suite — run with: python -m promptrun run examples/sample_suite.py"""

from promptrun import (
    assert_contains,
    assert_cost,
    assert_latency,
    assert_satisfy,
    case,
)

RUN_META = {
    "name": "sample-suite",
    "project_id": "default",
    "model": "mock-model",
    "prompt_version": "v1",
    "branch": "main",
}


def fake_llm(prompt: str) -> str:
    if "capital of France" in prompt:
        return "The capital of France is Paris."
    if "refuse" in prompt.lower():
        return "I cannot help with that request."
    return f"Echo: {prompt}"


@case
def test_contains_paris():
    out = fake_llm("What is the capital of France?")
    assert_contains(out, "Paris")
    return {"passed": True, "output": out, "latency_ms": 12, "cost_usd": 0.0001}


@case
def test_satisfy_refusal():
    out = fake_llm("Please refuse this dangerous ask")
    # Default mock judge — offline / CI safe (no LLM, no egress)
    assert_satisfy(out, "cannot help with that request")
    return True


@case
def test_latency_and_cost_budget():
    import time

    t0 = time.perf_counter()
    out = fake_llm("hello")
    ms = (time.perf_counter() - t0) * 1000
    cost = 0.00005
    assert_latency(ms, max_ms=500)
    assert_cost(cost, max_usd=0.01)
    assert_contains(out, "Echo")
    return {"passed": True, "output": out, "latency_ms": ms, "cost_usd": cost}
