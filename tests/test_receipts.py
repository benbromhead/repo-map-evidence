"""Tests for Unicode code-point evidence receipts and outcome grading."""

from __future__ import annotations

import pytest

from demo.baselines import load_fixture_bundle
from demo.models import SourceFile
from demo.receipt import build_and_verify_receipt, derive_line_range, grade_case_result, sha256_text


def test_unicode_code_point_offsets_and_utf8_byte_rejection() -> None:
    """Code-point offsets succeed on multi-byte Unicode while UTF-8 byte offsets fail."""
    bundle, _gold = load_fixture_bundle()
    src = bundle.sources["packages/ledger_engine/settlement.py"]

    quote = (
        "- JPY (¥): cross-border transfers settle T+2; when Tokyo bank holidays collide,\n"
        "      fallback rolls forward to the next joint Tokyo+UTC clearing business day (BOJ-NEXT)."
    )
    cp_start = src.text.index(quote)
    cp_end = cp_start + len(quote)
    utf8_start = len(src.text[:cp_start].encode("utf-8"))
    utf8_end = len(src.text[:cp_end].encode("utf-8"))

    # Confirm multi-byte UTF-8 characters precede the span so byte offsets differ
    assert utf8_start != cp_start
    assert utf8_end != cp_end

    valid_receipt = build_and_verify_receipt(
        source=src,
        start=cp_start,
        end=cp_end,
        quoted_text=quote,
        expected_commit=bundle.commit,
    )
    assert valid_receipt.valid_span is True
    assert valid_receipt.validation_error is None
    assert src.text[valid_receipt.start : valid_receipt.end] == valid_receipt.quoted_text
    assert (valid_receipt.start_line, valid_receipt.end_line) == (22, 23)

    # Supplying UTF-8 byte offsets must NOT silently translate; it must fail validation
    byte_offset_receipt = build_and_verify_receipt(
        source=src,
        start=utf8_start,
        end=utf8_end,
        quoted_text=quote,
        expected_commit=bundle.commit,
    )
    assert byte_offset_receipt.valid_span is False
    assert byte_offset_receipt.validation_error is not None


def test_receipt_rejects_out_of_bounds_digest_and_commit_mismatch() -> None:
    text = "Café — line 1\nEUR € line 2\n"
    src = SourceFile(
        source_id="sample.txt",
        repo="acme-ledger-toy",
        commit="abc123",
        path="sample.txt",
        sha256=sha256_text(text),
        text=text,
    )

    oob = build_and_verify_receipt(src, start=0, end=len(text) + 5, quoted_text=text)
    assert oob.valid_span is False

    empty_slice = build_and_verify_receipt(src, start=3, end=3, quoted_text="")
    assert empty_slice.valid_span is False

    bad_commit = build_and_verify_receipt(src, start=0, end=4, quoted_text="Café", expected_commit="wrong")
    assert bad_commit.valid_span is False

    bad_digest = build_and_verify_receipt(src, start=0, end=4, quoted_text="Café", expected_sha256="0" * 64)
    assert bad_digest.valid_span is False

    assert derive_line_range(text, 0, 4) == (1, 1)
    assert derive_line_range(text, 14, 19) == (2, 2)
    with pytest.raises(ValueError):
        derive_line_range(text, 5, 5)


def test_grading_separates_valid_slice_right_evidence_and_abstention() -> None:
    bundle, gold_labels = load_fixture_bundle()

    # 1. Valid slice on decoy legacy file fails right_evidence
    legacy_src = bundle.sources["packages/billing_core/legacy_fees.py"]
    decoy_quote = "Deprecated v1 archive — legacy enterprise tier override: 0.15% (15 bps)."
    d_start = legacy_src.text.index(decoy_quote)
    decoy_receipt = build_and_verify_receipt(legacy_src, d_start, d_start + len(decoy_quote), decoy_quote)
    assert decoy_receipt.valid_span is True

    outcome, valid_span, right_ev = grade_case_result(
        [decoy_receipt], abstained=False, gold_label=gold_labels["case_04_enterprise_fee_override"]
    )
    assert outcome == "wrong_evidence_valid_span"
    assert valid_span is True
    assert right_ev is False

    # 2. Valid slice on authoritative file succeeds
    active_src = bundle.sources["packages/billing_core/fees.py"]
    active_quote = (
        'ACTIVE_ENTERPRISE_RULE = (\n'
        '    "Active v2 billing removed legacy enterprise overrides; "\n'
        '    "all enterprise accounts use resolve_fee_schedule at 25 bps (0.25%) standard."\n'
        ')'
    )
    a_start = active_src.text.index(active_quote)
    active_receipt = build_and_verify_receipt(active_src, a_start, a_start + len(active_quote), active_quote)
    outcome2, valid_span2, right_ev2 = grade_case_result(
        [active_receipt], abstained=False, gold_label=gold_labels["case_04_enterprise_fee_override"]
    )
    assert outcome2 == "correct_evidence"
    assert valid_span2 is True
    assert right_ev2 is True

    # 3. Abstaining on cited case is false_abstention, not success
    outcome3, valid_span3, right_ev3 = grade_case_result(
        [], abstained=True, gold_label=gold_labels["case_04_enterprise_fee_override"]
    )
    assert outcome3 == "false_abstention"
    assert valid_span3 is None
    assert right_ev3 is False

    # 4. Abstaining on abstain case is correct_abstention
    outcome4, valid_span4, right_ev4 = grade_case_result(
        [], abstained=True, gold_label=gold_labels["case_06_absent_usdc_rail"]
    )
    assert outcome4 == "correct_abstention"
    assert valid_span4 is None
    assert right_ev4 is False

    # 5. Citing any valid slice on an abstain case is wrong_evidence_valid_span
    outcome5, valid_span5, right_ev5 = grade_case_result(
        [active_receipt], abstained=False, gold_label=gold_labels["case_06_absent_usdc_rail"]
    )
    assert outcome5 == "wrong_evidence_valid_span"
    assert valid_span5 is True
    assert right_ev5 is False


def test_implementation_lines_pass_while_partial_retry_wrong_lines_and_decoys_fail() -> None:
    bundle, gold_labels = load_fixture_bundle()
    settlement = bundle.sources["packages/ledger_engine/settlement.py"]
    retry = bundle.sources["packages/ledger_engine/retry.py"]

    # Case 03: implementation line L30 ("16:00 UTC") passes
    c3_start = settlement.text.index('cutoff_utc="16:00 UTC"') + len('cutoff_utc="')
    c3_rc = build_and_verify_receipt(settlement, c3_start, c3_start + len("16:00 UTC"), "16:00 UTC")
    assert (c3_rc.start_line, c3_rc.end_line) == (30, 30)
    assert grade_case_result([c3_rc], abstained=False, gold_label=gold_labels["case_03_eur_settlement_cutoff"]) == (
        "correct_evidence",
        True,
        True,
    )

    # Case 03 wrong branch (JPY L37 "12:00 UTC") MUST fail
    jpy_start = settlement.text.index('cutoff_utc="12:00 UTC"') + len('cutoff_utc="')
    jpy_rc = build_and_verify_receipt(settlement, jpy_start, jpy_start + len("12:00 UTC"), "12:00 UTC")
    assert grade_case_result([jpy_rc], abstained=False, gold_label=gold_labels["case_03_eur_settlement_cutoff"]) == (
        "wrong_evidence_valid_span",
        True,
        False,
    )

    # Case 05: implementation line L39 ("BOJ-NEXT ... Tokyo+UTC ...") passes
    c5_q = 'BOJ-NEXT (roll forward to next joint Tokyo+UTC clearing business day)"'
    c5_start = settlement.text.index(c5_q)
    c5_rc = build_and_verify_receipt(settlement, c5_start, c5_start + len(c5_q), c5_q)
    assert (c5_rc.start_line, c5_rc.end_line) == (39, 39)
    assert grade_case_result([c5_rc], abstained=False, gold_label=gold_labels["case_05_jpy_holiday_unicode"]) == (
        "correct_evidence",
        True,
        True,
    )

    # Case 02: partial spans missing max_attempts MUST remain a miss
    p1_q = "max_backoff_seconds: int = 45"
    p2_q = 'on_exhausted: str = "route_to_ledger_dead_letter_queue_and_freeze_batch"'
    p1 = build_and_verify_receipt(retry, retry.text.index(p1_q), retry.text.index(p1_q) + len(p1_q), p1_q)
    p2 = build_and_verify_receipt(retry, retry.text.index(p2_q), retry.text.index(p2_q) + len(p2_q), p2_q)
    assert grade_case_result(
        [p1, p2], abstained=False, gold_label=gold_labels["case_02_duplicated_retry_policy"]
    ) == ("wrong_evidence_valid_span", True, False)

    # Case 01: abstention MUST remain false_abstention
    assert grade_case_result([], abstained=True, gold_label=gold_labels["case_01_unique_symbol"]) == (
        "false_abstention",
        None,
        False,
    )
