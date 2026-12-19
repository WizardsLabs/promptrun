"""PromptRun Python companion SDK — emit RunResult 1.0.0 JSON for Cloud ingest.

Primary framework is TypeScript (@promptrun/core). This package is a thin companion,
not full parity.
"""

from .assertions import (
    AssertionError_,
    assert_contains,
    assert_cost,
    assert_latency,
    assert_not_tool,
    assert_satisfy,
    assert_tool,
)
from .expect import Expectation, expect
from .judge import mock_judge, openai_judge, resolve_judge
from .result import CaseResult, RunBuilder, RunResult, write_results
from .runner import case, run_suite
from .targets import HttpTarget, TargetResponse, ToolCall, target_http

__all__ = [
    "AssertionError_",
    "CaseResult",
    "Expectation",
    "HttpTarget",
    "RunBuilder",
    "RunResult",
    "TargetResponse",
    "ToolCall",
    "assert_contains",
    "assert_cost",
    "assert_latency",
    "assert_not_tool",
    "assert_satisfy",
    "assert_tool",
    "case",
    "expect",
    "mock_judge",
    "openai_judge",
    "resolve_judge",
    "run_suite",
    "target_http",
    "write_results",
]

__version__ = "1.0.0"
