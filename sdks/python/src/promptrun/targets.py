"""HTTP (and related) targets for the Python companion SDK parity subset."""

from __future__ import annotations

import json
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from typing import Any, Callable, Mapping, Optional, Sequence, Union


JsonDict = dict[str, Any]
InputMapper = Callable[[str], Any]
OutputMapper = Callable[[Any], str]
MockReply = Callable[[str], Union[str, Mapping[str, Any]]]
ToolCallsMapper = Callable[[Any, str], Sequence["ToolCall"]]


@dataclass
class ToolCall:
    """One tool/function call observed on a response (TS ToolCall parity)."""

    name: str
    arguments: dict[str, Any] = field(default_factory=dict)
    id: Optional[str] = None
    result: Any = None

    def to_dict(self) -> dict[str, Any]:
        d: dict[str, Any] = {"name": self.name, "arguments": dict(self.arguments)}
        if self.id is not None:
            d["id"] = self.id
        if self.result is not None:
            d["result"] = self.result
        return d


@dataclass
class TargetResponse:
    """Minimal TargetResponse for Python asserts (text, tools, cost, latency)."""

    text: str
    latency_ms: float = 0.0
    cost_usd: float = 0.0
    tool_calls: list[ToolCall] = field(default_factory=list)
    raw: Any = None
    turns: list[dict[str, Any]] = field(default_factory=list)
    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0
    judge_cost_usd: float = 0.0
    name: Optional[str] = None
    contexts: list[str] = field(default_factory=list)

    def __post_init__(self) -> None:
        if self.total_tokens <= 0:
            self.total_tokens = self.prompt_tokens + self.completion_tokens


def estimate_tokens(text: str) -> int:
    """Rough token estimate (~4 chars / token). Deterministic; no network."""
    if not text:
        return 0
    return max(1, len(text) // 4)


def estimate_cost_usd(
    prompt_tokens: int,
    completion_tokens: int,
    *,
    usd_per_1k_prompt: float = 0.00015,
    usd_per_1k_completion: float = 0.0006,
) -> float:
    """Cheap default pricing for HTTP/mock targets (gpt-4o-mini-ish)."""
    return (prompt_tokens / 1000.0) * usd_per_1k_prompt + (
        completion_tokens / 1000.0
    ) * usd_per_1k_completion


def normalize_tool_calls(
    source: Union[TargetResponse, Sequence[ToolCall], Sequence[Mapping[str, Any]], None],
) -> list[ToolCall]:
    """Accept TargetResponse, ToolCall list, or dict list."""
    if source is None:
        return []
    if isinstance(source, TargetResponse):
        return list(source.tool_calls)
    out: list[ToolCall] = []
    for item in source:
        if isinstance(item, ToolCall):
            out.append(item)
        elif isinstance(item, Mapping):
            args = item.get("arguments") or item.get("args") or {}
            if not isinstance(args, dict):
                args = {"value": args}
            out.append(
                ToolCall(
                    name=str(item.get("name", "")),
                    arguments=dict(args),
                    id=item.get("id"),
                    result=item.get("result"),
                )
            )
        else:
            raise TypeError(f"unsupported tool call item: {type(item)!r}")
    return out


class HttpTarget:
    """Sync HTTP target — mirrors TS `target.http` / `createHttpTarget`."""

    def __init__(
        self,
        url: str,
        *,
        method: str = "POST",
        headers: Optional[Mapping[str, str]] = None,
        input: Optional[InputMapper] = None,
        output: Optional[OutputMapper] = None,
        mock_reply: Optional[MockReply] = None,
        parse_tool_calls: Optional[ToolCallsMapper] = None,
        name: Optional[str] = None,
        timeout: float = 30.0,
        usd_per_1k_prompt: float = 0.00015,
        usd_per_1k_completion: float = 0.0006,
    ) -> None:
        self.url = url
        self.method = method
        self.headers = dict(headers or {})
        self._input: InputMapper = input or (lambda prompt: {"prompt": prompt})
        self._output: OutputMapper = output or _default_output
        self._mock_reply = mock_reply
        self._parse_tool_calls = parse_tool_calls
        self.name = name or f"http:{url}"
        self.kind = "http"
        self.timeout = timeout
        self.usd_per_1k_prompt = usd_per_1k_prompt
        self.usd_per_1k_completion = usd_per_1k_completion

    def ask(self, prompt: str) -> TargetResponse:
        body = self._input(prompt)
        started = time.perf_counter()
        raw: Any
        text: str
        contexts: list[str] = []
        try:
            raw = self._fetch(body)
            text = self._output(raw)
            contexts = _contexts_from(raw)
        except Exception:
            if self._mock_reply is None:
                raise
            mocked = self._mock_reply(prompt)
            text, contexts, mock_tools = _normalize_mock(mocked)
            raw = {"reply": text, "mock": True, "contexts": contexts}
            if mock_tools:
                raw["tool_calls"] = [c.to_dict() for c in mock_tools]
        latency_ms = (time.perf_counter() - started) * 1000.0
        prompt_tokens = estimate_tokens(prompt)
        completion_tokens = estimate_tokens(text)
        cost = estimate_cost_usd(
            prompt_tokens,
            completion_tokens,
            usd_per_1k_prompt=self.usd_per_1k_prompt,
            usd_per_1k_completion=self.usd_per_1k_completion,
        )
        tool_calls: list[ToolCall] = []
        if self._parse_tool_calls is not None:
            tool_calls = list(self._parse_tool_calls(raw, text))
        elif isinstance(raw, Mapping) and raw.get("tool_calls"):
            tool_calls = normalize_tool_calls(raw.get("tool_calls"))
        return TargetResponse(
            text=text,
            latency_ms=latency_ms,
            cost_usd=cost,
            tool_calls=tool_calls,
            raw=raw,
            turns=[
                {"role": "user", "content": prompt},
                {"role": "assistant", "content": text, "latencyMs": latency_ms},
            ],
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            name=self.name,
            contexts=contexts,
        )

    def _fetch(self, body: Any) -> Any:
        data = json.dumps(body).encode("utf-8")
        headers = {"Content-Type": "application/json", **self.headers}
        req = urllib.request.Request(
            self.url,
            data=data,
            headers=headers,
            method=self.method.upper(),
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                payload = resp.read().decode("utf-8")
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"HTTP {exc.code} from {self.url}: {err_body}") from exc
        except urllib.error.URLError as exc:
            raise RuntimeError(f"request failed for {self.url}: {exc.reason}") from exc
        if not payload.strip():
            return {}
        try:
            return json.loads(payload)
        except json.JSONDecodeError:
            return {"text": payload}


def _contexts_from(raw: Any) -> list[str]:
    if not isinstance(raw, Mapping):
        return []
    raw_contexts = raw.get("contexts")
    if isinstance(raw_contexts, list):
        return [str(item) for item in raw_contexts if str(item).strip()]
    retrieved = raw.get("retrieved")
    if isinstance(retrieved, list):
        out: list[str] = []
        for item in retrieved:
            if isinstance(item, Mapping) and item.get("text"):
                out.append(str(item["text"]))
            elif isinstance(item, str):
                out.append(item)
        return out
    return []


def _normalize_mock(
    mocked: Union[str, Mapping[str, Any]],
) -> tuple[str, list[str], list[ToolCall]]:
    if isinstance(mocked, str):
        return mocked, [], []
    text = str(mocked.get("text") or mocked.get("reply") or "")
    contexts = _contexts_from(mocked)
    tools = normalize_tool_calls(mocked.get("tool_calls") or mocked.get("toolCalls"))
    return text, contexts, tools


def _default_output(raw: Any) -> str:
    if isinstance(raw, str):
        return raw
    if isinstance(raw, Mapping):
        for key in ("reply", "text", "output", "content", "message"):
            if key in raw and raw[key] is not None:
                val = raw[key]
                if isinstance(val, Mapping) and "content" in val:
                    return str(val["content"])
                return str(val)
        choices = raw.get("choices")
        if isinstance(choices, list) and choices:
            msg = choices[0].get("message") if isinstance(choices[0], Mapping) else None
            if isinstance(msg, Mapping) and msg.get("content") is not None:
                return str(msg["content"])
    return json.dumps(raw)


def target_http(
    url: str,
    *,
    method: str = "POST",
    headers: Optional[Mapping[str, str]] = None,
    input: Optional[InputMapper] = None,
    output: Optional[OutputMapper] = None,
    mock_reply: Optional[MockReply] = None,
    parse_tool_calls: Optional[ToolCallsMapper] = None,
    name: Optional[str] = None,
    timeout: float = 30.0,
    usd_per_1k_prompt: float = 0.00015,
    usd_per_1k_completion: float = 0.0006,
) -> HttpTarget:
    """Create an HTTP target (TS `target.http` parity).

    Pass `mock_reply` for offline / CI runs when the URL is unreachable.
    Optional `parse_tool_calls(raw, text)` extracts tool calls from the JSON body.
    """
    return HttpTarget(
        url,
        method=method,
        headers=headers,
        input=input,
        output=output,
        mock_reply=mock_reply,
        parse_tool_calls=parse_tool_calls,
        name=name,
        timeout=timeout,
        usd_per_1k_prompt=usd_per_1k_prompt,
        usd_per_1k_completion=usd_per_1k_completion,
    )
