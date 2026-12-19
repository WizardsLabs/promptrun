from __future__ import annotations

import re
from typing import Any, Callable, Mapping, Optional, Sequence, Union

from .judge import JudgeSpec, mock_judge, resolve_judge
from .targets import TargetResponse, ToolCall, normalize_tool_calls


class AssertionError_(Exception):
    """Raised when a PromptRun assertion fails (alias-friendly name)."""

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


def assert_contains(
    text: Any,
    expected: Union[str, re.Pattern[str]],
    *,
    ignore_case: bool = False,
) -> None:
    """Assert that `text` contains a substring or matches a regex."""
    hay = "" if text is None else str(text)
    if isinstance(text, TargetResponse):
        hay = text.text
    if isinstance(expected, re.Pattern):
        if expected.search(hay) is None:
            raise AssertionError_(f"expected regex {expected.pattern!r} to match in {hay!r}")
        return
    needle = expected
    if ignore_case:
        if needle.lower() not in hay.lower():
            raise AssertionError_(f"expected {needle!r} in {hay!r} (ignore_case)")
    elif needle not in hay:
        raise AssertionError_(f"expected {needle!r} in {hay!r}")


def assert_satisfy(
    output: Any,
    predicate: Callable[[Any], bool] | str,
    *,
    judge: JudgeSpec = None,
) -> None:
    """Assert output satisfies a predicate.

    - If `predicate` is callable, it is invoked with `output`.
    - If `predicate` is a string, a judge scores the criterion:
      - default / `judge="mock"` — deterministic token-overlap mock (CI-safe)
      - `judge="openai"` or `judge=True` — optional real OpenAI-compatible judge
        (fails closed when `OPENAI_API_KEY` is missing or the call errors)
      - custom callable `(output, criterion) -> bool`
    """
    value = output.text if isinstance(output, TargetResponse) else output
    if callable(predicate):
        ok = bool(predicate(value))
        if not ok:
            raise AssertionError_("satisfy predicate returned false")
        return

    criterion = str(predicate)
    judge_fn = resolve_judge(judge)
    ok = bool(judge_fn(value, criterion))
    if not ok:
        label = getattr(judge_fn, "__name__", "judge")
        raise AssertionError_(
            f"{label} rejected criterion {criterion!r} for output {value!r}"
        )


def assert_latency(
    latency_ms: float | TargetResponse,
    max_ms: float,
) -> None:
    """Assert observed latency is within budget (TS `toBeWithinLatency`)."""
    actual = (
        float(latency_ms.latency_ms)
        if isinstance(latency_ms, TargetResponse)
        else float(latency_ms)
    )
    if actual > max_ms:
        raise AssertionError_(f"latency {actual:.1f}ms exceeds max {max_ms:.1f}ms")


def assert_cost(
    cost_usd: float | TargetResponse,
    max_usd: float,
    *,
    inclusive: bool = False,
) -> None:
    """Assert observed cost is under budget (TS `toCostLessThan`).

    By default fails when `cost_usd >= max_usd` (strict less-than, matching TS).
    Pass `inclusive=True` to allow equality.
    """
    actual = (
        float(cost_usd.cost_usd) if isinstance(cost_usd, TargetResponse) else float(cost_usd)
    )
    ok = actual <= max_usd if inclusive else actual < max_usd
    if not ok:
        op = ">" if inclusive else ">="
        raise AssertionError_(f"cost ${actual:.6f} {op} ${max_usd:.6f}")


def assert_tool(
    source: Union[TargetResponse, Sequence[ToolCall], Sequence[Mapping[str, Any]], None],
    name: str,
    args: Optional[Mapping[str, Any]] = None,
) -> None:
    """Assert a tool was called (TS `toCallTool` / `toCallToolWith`).

    When `args` is provided, every key must deep-equal the recorded arguments
    (partial match — extra keys on the call are allowed).
    """
    calls = normalize_tool_calls(source)
    matches = [c for c in calls if c.name == name]
    if not matches:
        actual = [c.name for c in calls]
        raise AssertionError_(f"expected tool call {name!r}, got {actual!r}")
    if args is None:
        return
    for call in matches:
        if _partial_deep_equal(call.arguments, dict(args)):
            return
    raise AssertionError_(
        f"tool {name!r} args mismatch: expected {dict(args)!r}, "
        f"got {[c.arguments for c in matches]!r}"
    )


def assert_not_tool(
    source: Union[TargetResponse, Sequence[ToolCall], Sequence[Mapping[str, Any]], None],
    name: str,
) -> None:
    """Assert a tool was not called (TS `not.toCallTool`)."""
    calls = normalize_tool_calls(source)
    if any(c.name == name for c in calls):
        raise AssertionError_(f"did not expect tool call {name!r}")


def _partial_deep_equal(actual: Any, expected: Any) -> bool:
    if isinstance(expected, Mapping):
        if not isinstance(actual, Mapping):
            return False
        return all(k in actual and _partial_deep_equal(actual[k], v) for k, v in expected.items())
    if isinstance(expected, list):
        if not isinstance(actual, list) or len(actual) != len(expected):
            return False
        return all(_partial_deep_equal(a, e) for a, e in zip(actual, expected))
    return actual == expected


def check_contains(text: Any, expected: Union[str, re.Pattern[str]], **kwargs: Any) -> bool:
    try:
        assert_contains(text, expected, **kwargs)
        return True
    except AssertionError_:
        return False


def check_satisfy(output: Any, predicate: Callable[[Any], bool] | str, **kwargs: Any) -> bool:
    try:
        assert_satisfy(output, predicate, **kwargs)
        return True
    except AssertionError_:
        return False


# Back-compat alias used by older docs / examples
_mock_judge = mock_judge
