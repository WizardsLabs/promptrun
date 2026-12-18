"""PromptRun Python SDK — emit RunResult 1.0.0 JSON for Cloud ingest."""

from .assertions import assert_contains, assert_latency, assert_satisfy
from .result import CaseResult, RunBuilder, RunResult, write_results
from .runner import case, run_suite

__all__ = [
    "CaseResult",
    "RunBuilder",
    "RunResult",
    "assert_contains",
    "assert_latency",
    "assert_satisfy",
    "case",
    "run_suite",
    "write_results",
]

__version__ = "1.0.0"
