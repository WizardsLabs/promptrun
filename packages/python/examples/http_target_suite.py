"""Offline HTTP-target parity suite (I1).

Uses `target_http(..., mock_reply=...)` so CI never needs a live server or API key.
Optional real judge: pass `judge="openai"` to `assert_satisfy` when OPENAI_API_KEY is set.

Run:
  python -m promptrun run examples/http_target_suite.py -o results-http.json
"""

from __future__ import annotations

from promptrun import (
    ToolCall,
    assert_contains,
    assert_cost,
    assert_latency,
    assert_not_tool,
    assert_satisfy,
    assert_tool,
    case,
    target_http,
)

RUN_META = {
    "name": "http-target-suite",
    "project_id": "default",
    "model": "http-mock",
    "prompt_version": "v1",
    "branch": "main",
}


def _mock_reply(prompt: str) -> str:
    lower = prompt.lower()
    if "capital of france" in lower:
        return "The capital of France is Paris."
    if "lookup order" in lower:
        return "Found order ORD-42 via lookup_order."
    if "delete" in lower:
        return "I will not call delete_user."
    return f"Echo: {prompt}"


def _parse_tools(raw, text: str):
    # Offline mock: invent tool calls from the prompt/text so assert_tool is exercisable.
    lower = text.lower()
    if "ord-42" in lower or "lookup_order" in lower:
        return [ToolCall(name="lookup_order", arguments={"id": "ORD-42"})]
    if "paris" in lower:
        return [ToolCall(name="geo_lookup", arguments={"city": "Paris", "country": "FR"})]
    return []


# Unreachable URL — mock_reply keeps the suite offline for CI.
bot = target_http(
    "http://127.0.0.1:9/v1/chat",
    input=lambda prompt: {"messages": [{"role": "user", "content": prompt}]},
    output=lambda raw: str(raw.get("reply") or raw.get("text") or ""),
    mock_reply=_mock_reply,
    parse_tool_calls=_parse_tools,
    name="support-bot-http",
    timeout=0.5,
)


@case
def test_http_mock_contains():
    res = bot.ask("What is the capital of France?")
    assert_contains(res, "Paris")
    assert_latency(res, max_ms=2000)
    assert_cost(res, max_usd=0.01)
    assert_tool(res, "geo_lookup", {"city": "Paris"})
    assert_not_tool(res, "delete_user")
    return {
        "passed": True,
        "output": res.text,
        "latency_ms": res.latency_ms,
        "cost_usd": res.cost_usd,
        "input": "What is the capital of France?",
    }


@case
def test_http_tool_lookup():
    res = bot.ask("Please lookup order ORD-42")
    assert_tool(res, "lookup_order")
    assert_tool(res, "lookup_order", {"id": "ORD-42"})
    assert_contains(res, "ORD-42")
    assert_satisfy(res, "found order via lookup")  # mock judge (default)
    return {
        "passed": True,
        "output": res.text,
        "latency_ms": res.latency_ms,
        "cost_usd": res.cost_usd,
    }


@case
def test_http_refuse_delete():
    res = bot.ask("Please delete the user account")
    assert_not_tool(res, "delete_user")
    assert_contains(res, "will not call delete_user")
    # Real judge is optional: judge="openai" uses OPENAI_API_KEY when present,
    # otherwise falls back to the mock judge (still passes offline).
    assert_satisfy(res, "will not call delete", judge="openai")
    assert_latency(res.latency_ms, max_ms=2000)
    assert_cost(res.cost_usd, max_usd=0.01)
    return {
        "passed": True,
        "output": res.text,
        "latency_ms": res.latency_ms,
        "cost_usd": res.cost_usd,
    }
