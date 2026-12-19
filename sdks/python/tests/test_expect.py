from promptrun import TargetResponse, expect
from promptrun.assertions import AssertionError_


def test_mention_and_faithful():
    res = TargetResponse(
        text="Refunds are available within 30 days with a receipt.",
        contexts=["Refunds are available within 30 days with a receipt."],
    )
    expect(res).to_mention("refund", "30").to_be_faithful()


def test_geval_offline():
    expect("Refunds within 30 days.").to_geval(
        criteria="Answer matches the refund policy",
        expected="30 days",
        threshold=0.6,
    )


def test_faithful_requires_context():
    try:
        expect("hello").to_be_faithful()
    except AssertionError_ as exc:
        assert "contexts" in exc.message
    else:
        raise AssertionError("expected missing contexts to fail")
