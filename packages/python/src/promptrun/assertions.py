from __future__ import annotations

import re
from typing import Any, Callable, Optional, Union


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
    judge: Optional[Callable[[Any, str], bool]] = None,
) -> None:
    """Assert output satisfies a predicate.

    - If `predicate` is callable, it is invoked with `output`.
    - If `predicate` is a string, a mock judge is used (or a custom `judge`).
      The built-in mock judge checks that the lowercase criterion words appear
      in the stringified output (enough for local tests without an LLM).
    """
    if callable(predicate):
        ok = bool(predicate(output))
        if not ok:
            raise AssertionError_("satisfy predicate returned false")
        return

    criterion = str(predicate)
    if judge is not None:
        ok = bool(judge(output, criterion))
    else:
        ok = _mock_judge(output, criterion)
    if not ok:
        raise AssertionError_(f"mock judge rejected criterion {criterion!r} for output {output!r}")


def _mock_judge(output: Any, criterion: str) -> bool:
    """Deterministic stand-in for an LLM judge."""
    text = str(output).lower()
    tokens = [t for t in re.split(r"[^a-z0-9]+", criterion.lower()) if len(t) > 2]
    if not tokens:
        return bool(text.strip())
    hits = sum(1 for t in tokens if t in text)
    return hits >= max(1, (len(tokens) + 1) // 2)


def assert_latency(latency_ms: float, max_ms: float) -> None:
    """Assert observed latency is within budget."""
    if latency_ms > max_ms:
        raise AssertionError_(f"latency {latency_ms:.1f}ms exceeds max {max_ms:.1f}ms")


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
