"""Offline RAG companion suite.

Run:
  python -m promptrun run examples/rag_suite.py -o /tmp/promptrun-py-rag.json
  pytest examples/rag_suite.py
"""

from __future__ import annotations

from promptrun import ToolCall, case, expect, target_http

POLICY = "Refunds are available within 30 days with a receipt. Unused items only."


def _mock_reply(prompt: str):
    lower = prompt.lower()
    if "return" in lower or "refund" in lower:
        return {
            "text": "Refunds are available within 30 days with a receipt.",
            "contexts": [POLICY],
            "tool_calls": [ToolCall(name="lookup_order", arguments={"id": "4471"})],
        }
    return {"text": "I can help with orders and refunds.", "contexts": [POLICY]}


bot = target_http(
    "http://127.0.0.1:9/v1/chat",
    mock_reply=_mock_reply,
    name="rag-companion",
    timeout=0.5,
)


@case
def test_refund():
    res = bot.ask("Can I return this?")
    expect(res).to_mention("refund")
    expect(res).to_be_faithful()
    expect(res).to_call_tool("lookup_order")
    expect(res).to_geval(
        criteria="Answer matches the refund policy",
        expected="30 days",
        input="Can I return this?",
        threshold=0.6,
    )
