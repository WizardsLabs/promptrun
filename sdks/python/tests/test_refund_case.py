"""Collected by the pytest plugin because it uses @case, not a test_ name."""

from promptrun import case, expect


@case
def refund_window():
    expect("Refunds within 30 days.").to_mention("refund")
