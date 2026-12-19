"""pytest plugin: collect `@case` functions even when they are not named test_*."""

from __future__ import annotations

import pytest


def pytest_pycollect_makeitem(collector: pytest.Collector, name: str, obj: object):
    if not callable(obj) or not getattr(obj, "_promptrun_case", False):
        return None
    if name.startswith("test_"):
        return None
    return pytest.Function.from_parent(collector, name=name, callobj=obj)


def pytest_configure(config: pytest.Config) -> None:
    config.addinivalue_line(
        "markers",
        "promptrun: PromptRun companion case (applied automatically to @case functions)",
    )
