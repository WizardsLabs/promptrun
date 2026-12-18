from __future__ import annotations

import json
import time
import uuid
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable, Mapping, MutableMapping, Optional


SCHEMA_VERSION = "1.0.0"


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


@dataclass
class CaseResult:
    name: str
    passed: bool
    status: str = "pass"
    latency_ms: float = 0.0
    cost_usd: float = 0.0
    id: Optional[str] = None
    model: Optional[str] = None
    prompt_version: Optional[str] = None
    input: Any = None
    output: Any = None
    expected: Any = None
    error: Optional[str] = None
    traces: Any = None
    metadata: MutableMapping[str, Any] = field(default_factory=dict)

    def __post_init__(self) -> None:
        if self.id is None:
            self.id = self.name
        if self.passed and self.status == "fail":
            self.status = "pass"
        if not self.passed and self.status == "pass":
            self.status = "fail"

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        # Emit both snake_case and common camelCase aliases for Cloud.
        d["latencyMs"] = d["latency_ms"]
        d["costUsd"] = d["cost_usd"]
        if self.prompt_version is not None:
            d["promptVersion"] = self.prompt_version
        d["caseId"] = d["id"]
        return d


@dataclass
class RunResult:
    schema_version: str = SCHEMA_VERSION
    id: str = field(default_factory=lambda: f"run_{uuid.uuid4().hex[:16]}")
    project_id: str = "default"
    name: str = "run"
    status: str = "pass"
    passed: bool = True
    started_at: Optional[str] = None
    finished_at: Optional[str] = None
    commit: Optional[str] = None
    branch: Optional[str] = None
    prompt_version: Optional[str] = None
    model: Optional[str] = None
    upload_mode: str = "results-only"
    cases: list[CaseResult] = field(default_factory=list)
    metadata: MutableMapping[str, Any] = field(default_factory=dict)
    summary: MutableMapping[str, Any] = field(default_factory=dict)

    def finalize(self) -> "RunResult":
        if self.started_at is None:
            self.started_at = _utc_now()
        if self.finished_at is None:
            self.finished_at = _utc_now()
        total = len(self.cases)
        passed = sum(1 for c in self.cases if c.passed)
        failed = sum(1 for c in self.cases if not c.passed and c.status != "skip")
        cost = sum(c.cost_usd for c in self.cases)
        latency = (sum(c.latency_ms for c in self.cases) / total) if total else 0.0
        pass_rate = (passed / total) if total else 1.0
        self.passed = failed == 0
        self.status = "pass" if self.passed else "fail"
        self.summary = {
            "total": total,
            "passed": passed,
            "failed": failed,
            "skipped": sum(1 for c in self.cases if c.status == "skip"),
            "passRate": pass_rate,
            "pass_rate": pass_rate,
            "totalCostUsd": cost,
            "total_cost_usd": cost,
            "avgLatencyMs": latency,
            "avg_latency_ms": latency,
        }
        return self

    def to_dict(self) -> dict[str, Any]:
        self.finalize()
        return {
            "schemaVersion": self.schema_version,
            "schema_version": self.schema_version,
            "id": self.id,
            "projectId": self.project_id,
            "project_id": self.project_id,
            "name": self.name,
            "status": self.status,
            "passed": self.passed,
            "startedAt": self.started_at,
            "started_at": self.started_at,
            "finishedAt": self.finished_at,
            "finished_at": self.finished_at,
            "commit": self.commit,
            "branch": self.branch,
            "promptVersion": self.prompt_version,
            "prompt_version": self.prompt_version,
            "model": self.model,
            "uploadMode": self.upload_mode,
            "upload_mode": self.upload_mode,
            "metadata": dict(self.metadata),
            "summary": dict(self.summary),
            "cases": [c.to_dict() for c in self.cases],
        }


class RunBuilder:
    """Collect cases into a RunResult."""

    def __init__(
        self,
        *,
        name: str = "run",
        project_id: str = "default",
        model: Optional[str] = None,
        prompt_version: Optional[str] = None,
        commit: Optional[str] = None,
        branch: Optional[str] = None,
        upload_mode: str = "results-only",
        metadata: Optional[Mapping[str, Any]] = None,
    ) -> None:
        self._run = RunResult(
            name=name,
            project_id=project_id,
            model=model,
            prompt_version=prompt_version,
            commit=commit,
            branch=branch,
            upload_mode=upload_mode,
            metadata=dict(metadata or {}),
            started_at=_utc_now(),
        )

    def add(self, case: CaseResult) -> "RunBuilder":
        if case.model is None:
            case.model = self._run.model
        if case.prompt_version is None:
            case.prompt_version = self._run.prompt_version
        self._run.cases.append(case)
        return self

    def case(
        self,
        name: str,
        *,
        passed: bool,
        latency_ms: float = 0.0,
        cost_usd: float = 0.0,
        **kwargs: Any,
    ) -> "RunBuilder":
        return self.add(
            CaseResult(
                name=name,
                passed=passed,
                latency_ms=latency_ms,
                cost_usd=cost_usd,
                **kwargs,
            )
        )

    def build(self) -> RunResult:
        return self._run.finalize()


def write_results(run: RunResult, path: str | Path = "results.json") -> Path:
    out = Path(path)
    out.write_text(json.dumps(run.to_dict(), indent=2) + "\n", encoding="utf-8")
    return out


def timed_call(fn, *args, **kwargs):
    """Call fn and return (result, latency_ms)."""
    t0 = time.perf_counter()
    result = fn(*args, **kwargs)
    ms = (time.perf_counter() - t0) * 1000.0
    return result, ms


def merge_cases(cases: Iterable[CaseResult]) -> list[CaseResult]:
    return list(cases)
