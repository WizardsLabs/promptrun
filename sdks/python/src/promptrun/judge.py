"""Judges for `assert_satisfy` — mock by default; optional real OpenAI-compatible judge."""

from __future__ import annotations

import json
import os
import re
import urllib.error
import urllib.request
from typing import Any, Callable, Optional, Union

JudgeFn = Callable[[Any, str], bool]
JudgeSpec = Union[None, str, bool, JudgeFn]


def mock_judge(output: Any, criterion: str) -> bool:
    """Deterministic stand-in for an LLM judge (token overlap)."""
    text = str(output).lower()
    tokens = [t for t in re.split(r"[^a-z0-9]+", criterion.lower()) if len(t) > 2]
    if not tokens:
        return bool(text.strip())
    hits = sum(1 for t in tokens if t in text)
    return hits >= max(1, (len(tokens) + 1) // 2)


def openai_judge(
    output: Any,
    criterion: str,
    *,
    api_key: Optional[str] = None,
    model: Optional[str] = None,
    base_url: Optional[str] = None,
    fallback_to_mock: bool = False,
) -> bool:
    """Optional real judge via OpenAI-compatible chat completions.

    Requires `OPENAI_API_KEY` (or `api_key=`). A missing key or HTTP error
    fails the check. Pass `fallback_to_mock=True` to restore mock fallback.
    """
    key = api_key or os.environ.get("OPENAI_API_KEY")
    if not key:
        if fallback_to_mock:
            return mock_judge(output, criterion)
        raise RuntimeError("openai_judge requires OPENAI_API_KEY or api_key=")

    model_name = model or os.environ.get("PROMPTRUN_JUDGE_MODEL") or "gpt-4o-mini"
    root = (base_url or os.environ.get("OPENAI_BASE_URL") or "https://api.openai.com/v1").rstrip(
        "/"
    )
    prompt = (
        "You are a strict LLM output judge. Score 0-1 whether the RESPONSE "
        "satisfies the CRITERION. Reply JSON only: "
        '{"score":number,"passed":boolean,"rationale":string}\n\n'
        f"CRITERION:\n{criterion}\n\nRESPONSE:\n{output}"
    )
    body = json.dumps(
        {
            "model": model_name,
            "temperature": 0,
            "response_format": {"type": "json_object"},
            "messages": [{"role": "user", "content": prompt}],
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        f"{root}/chat/completions",
        data=body,
        headers={
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, json.JSONDecodeError) as exc:
        if fallback_to_mock:
            return mock_judge(output, criterion)
        raise RuntimeError(f"openai_judge failed closed: {exc}") from exc

    content = ""
    choices = payload.get("choices") if isinstance(payload, dict) else None
    if isinstance(choices, list) and choices:
        msg = choices[0].get("message") if isinstance(choices[0], dict) else None
        if isinstance(msg, dict):
            content = str(msg.get("content") or "")
    try:
        parsed = json.loads(content) if content else {}
    except json.JSONDecodeError:
        parsed = {}
    if isinstance(parsed, dict) and "passed" in parsed:
        return bool(parsed["passed"])
    score = parsed.get("score") if isinstance(parsed, dict) else None
    if isinstance(score, (int, float)):
        return float(score) >= 0.5
    if fallback_to_mock:
        return mock_judge(output, criterion)
    raise RuntimeError("openai_judge failed closed: judge returned no score")


def resolve_judge(judge: JudgeSpec = None) -> JudgeFn:
    """Resolve a judge spec to a callable.

    - `None` / `"mock"` / `False` → mock_judge
    - `"openai"` / `True` → openai_judge (fails closed without a key or on HTTP error)
    - callable → used as-is
    """
    if judge is None or judge is False or judge == "mock":
        return mock_judge
    if judge is True or judge == "openai":
        return openai_judge
    if callable(judge):
        return judge
    raise TypeError(f"unsupported judge spec: {judge!r}")
