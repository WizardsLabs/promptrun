from __future__ import annotations

import importlib.util
import inspect
import sys
import time
import traceback
from pathlib import Path
from typing import Any, Callable, Iterable, Optional

from .assertions import AssertionError_
from .result import CaseResult, RunBuilder, RunResult, write_results


CaseFn = Callable[..., Any]


def _load_module(path: Path):
    name = f"promptrun_user_{path.stem}"
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"cannot load {path}")
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


def _discover_cases(mod) -> list[tuple[str, CaseFn]]:
    cases: list[tuple[str, CaseFn]] = []
    # Explicit registry
    registry = getattr(mod, "CASES", None)
    if isinstance(registry, dict):
        for name, fn in registry.items():
            if callable(fn):
                cases.append((str(name), fn))
        return cases
    if isinstance(registry, (list, tuple)):
        for item in registry:
            if callable(item):
                cases.append((item.__name__, item))
        return cases

    for name, obj in inspect.getmembers(mod, inspect.isfunction):
        if name.startswith("test_") or getattr(obj, "_promptrun_case", False):
            cases.append((name, obj))
    return cases


def case(fn: CaseFn | None = None, *, name: str | None = None):
    """Decorator to mark a function as a PromptRun case."""

    def deco(f: CaseFn) -> CaseFn:
        f._promptrun_case = True  # type: ignore[attr-defined]
        if name:
            f._promptrun_name = name  # type: ignore[attr-defined]
        return f

    if fn is not None:
        return deco(fn)
    return deco


def run_suite(
    module_path: str | Path,
    *,
    name: str = "python-suite",
    project_id: str = "default",
    model: Optional[str] = None,
    prompt_version: Optional[str] = None,
    commit: Optional[str] = None,
    branch: Optional[str] = None,
    upload_mode: str = "results-only",
    output: str | Path = "results.json",
) -> RunResult:
    path = Path(module_path).resolve()
    mod = _load_module(path)
    discovered = _discover_cases(mod)

    meta = getattr(mod, "RUN_META", {}) or {}
    builder = RunBuilder(
        name=str(meta.get("name", name)),
        project_id=str(meta.get("project_id", project_id)),
        model=meta.get("model", model),
        prompt_version=meta.get("prompt_version", prompt_version),
        commit=meta.get("commit", commit),
        branch=meta.get("branch", branch),
        upload_mode=str(meta.get("upload_mode", upload_mode)),
        metadata={"source": str(path), **dict(meta.get("metadata", {}))},
    )

    for case_name, fn in discovered:
        display = getattr(fn, "_promptrun_name", case_name)
        t0 = time.perf_counter()
        try:
            result = fn()
            latency = (time.perf_counter() - t0) * 1000.0
            if isinstance(result, CaseResult):
                if result.latency_ms <= 0:
                    result.latency_ms = latency
                builder.add(result)
            elif isinstance(result, dict):
                passed = bool(result.get("passed", True))
                builder.case(
                    str(result.get("name", display)),
                    passed=passed,
                    latency_ms=float(result.get("latency_ms", latency)),
                    cost_usd=float(result.get("cost_usd", 0)),
                    output=result.get("output"),
                    input=result.get("input"),
                    expected=result.get("expected"),
                    error=result.get("error"),
                )
            else:
                # Returning truthy / None means pass; False means fail.
                passed = True if result is None else bool(result)
                builder.case(str(display), passed=passed, latency_ms=latency, output=result)
        except AssertionError_ as exc:
            latency = (time.perf_counter() - t0) * 1000.0
            builder.case(
                str(display),
                passed=False,
                latency_ms=latency,
                error=exc.message,
                status="fail",
            )
        except Exception as exc:  # noqa: BLE001 — surface user test errors
            latency = (time.perf_counter() - t0) * 1000.0
            builder.case(
                str(display),
                passed=False,
                latency_ms=latency,
                error=f"{type(exc).__name__}: {exc}",
                status="error",
                traces=traceback.format_exc(),
            )

    run = builder.build()
    write_results(run, output)
    return run
