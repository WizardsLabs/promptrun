"""Companion `expect` API — the checks Python teams run against a response.

This is not a second framework. Cases still emit RunResult JSON. The TypeScript
engine remains the primary suite runner.
"""

from __future__ import annotations

import re
from typing import Any, Optional, Sequence

from .assertions import AssertionError_, assert_tool
from .judge import JudgeSpec, mock_judge, resolve_judge
from .targets import TargetResponse


def _text(value: Any) -> str:
    if isinstance(value, TargetResponse):
        return value.text
    return "" if value is None else str(value)


def _tokens(text: str) -> list[str]:
    return [t for t in re.split(r"[^a-z0-9]+", text.lower()) if len(t) > 2]


class Expectation:
    """Chainable checks. Failures raise `AssertionError_`."""

    def __init__(self, value: Any) -> None:
        self.value = value
        self.text = _text(value)
        self.response = value if isinstance(value, TargetResponse) else None

    def to_mention(self, *keywords: str) -> "Expectation":
        lower = self.text.lower()
        missing = [k for k in keywords if k.lower() not in lower]
        if missing:
            raise AssertionError_(f"missing mentions: {', '.join(missing)}")
        return self

    def to_contain(self, substring: str) -> "Expectation":
        if substring not in self.text:
            raise AssertionError_(f"expected {substring!r} in {self.text!r}")
        return self

    def to_call_tool(self, name: str, args: Optional[dict[str, Any]] = None) -> "Expectation":
        assert_tool(self.value, name, args)
        return self

    def to_satisfy(
        self,
        criterion: str,
        *,
        judge: JudgeSpec = None,
        expected: Optional[str] = None,
        input: Optional[str] = None,
    ) -> "Expectation":
        judge_fn = resolve_judge(judge)
        blob = self.text
        if input:
            blob = f"{blob}\nINPUT: {input}"
        if expected:
            blob = f"{blob}\nEXPECTED: {expected}"
        # Mock overlap scores the reply. Input/expected are included for a live judge prompt.
        scored = self.text if judge_fn is mock_judge else blob
        if expected and judge_fn is mock_judge:
            scored = f"{self.text}\n{expected}"
            criterion = f"{criterion}\n{expected}"
        if not judge_fn(scored, criterion):
            raise AssertionError_(f"criterion not satisfied: {criterion!r}")
        return self

    def to_be_faithful(
        self,
        threshold: float = 0.5,
        contexts: Optional[Sequence[str]] = None,
    ) -> "Expectation":
        corpus = list(contexts or [])
        if not corpus and self.response is not None:
            corpus = list(self.response.contexts)
        if not corpus:
            raise AssertionError_("to_be_faithful needs contexts on the response or an explicit list")
        answer = _tokens(self.text)
        ctx = set(_tokens(" ".join(corpus)))
        if not answer:
            score = 0.0
        else:
            score = sum(1 for t in answer if t in ctx) / len(answer)
        if score < threshold:
            raise AssertionError_(
                f"faithfulness {score:.3f} < {threshold} (answer tokens supported by context)"
            )
        return self

    def to_geval(
        self,
        *,
        criteria: str,
        expected: Optional[str] = None,
        input: Optional[str] = None,
        threshold: float = 0.5,
        name: str = "G-Eval",
        evaluation_steps: Optional[Sequence[str]] = None,
        judge: JudgeSpec = None,
    ) -> "Expectation":
        steps = list(evaluation_steps or [])
        criterion = " ".join([name, criteria, *steps])
        judge_fn = resolve_judge(judge)
        if judge_fn is mock_judge:
            hay = self.text.lower()
            needles = _tokens(criteria + " " + (expected or ""))
            overlap = 1.0 if not needles else sum(1 for t in needles if t in hay) / len(needles)
            if expected:
                exp = _tokens(expected)
                exp_overlap = 1.0 if not exp else sum(1 for t in exp if t in hay) / len(exp)
                overlap = max(overlap, exp_overlap)
            score = min(1.0, 0.25 + overlap * 0.75)
            if score < threshold:
                raise AssertionError_(f"G-Eval {name} {score:.3f} < {threshold}")
            return self
        prompt = criteria
        if input:
            prompt += f"\nINPUT: {input}"
        if expected:
            prompt += f"\nEXPECTED: {expected}"
        if steps:
            prompt += "\nSTEPS: " + " | ".join(steps)
        if not judge_fn(self.text, prompt):
            raise AssertionError_(f"G-Eval {name} failed: {criteria}")
        return self


def expect(value: Any) -> Expectation:
    """Start a companion assertion chain on a string or TargetResponse."""
    return Expectation(value)
