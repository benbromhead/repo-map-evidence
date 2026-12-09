"""Tests for shared repo-map invariants, fair baselines, and metric reporting."""

from __future__ import annotations

from demo.baselines import load_fixture_bundle
from demo.metrics import summarize_arm
from demo.models import MetricRow
from demo.runner import run_repomap

REQUIRED_METRIC_FIELDS = {
    "case_id",
    "arm",
    "mode",
    "model",
    "version",
    "outcome",
    "valid_span",
    "right_evidence",
    "abstained",
    "end_to_end_ms",
    "tool_calls",
    "input_uncached_tokens",
    "input_cached_tokens",
    "output_tokens",
    "selector_tokens",
    "measured_cost",
}


def test_fixture_benchmark_invariants_and_schema() -> None:
    report = run_repomap(mode="fixture")
    bundle, _gold = load_fixture_bundle()

    assert report["replay_label"] == "synthetic_fixture_replay"
    assert report["live_api_run"] is False
    assert report["invariants"]["shared_map_checksum_identical_across_map_arms"] is True
    assert report["invariants"]["no_map_baseline_reported_separately"] is True

    summaries = report["arm_summaries"]
    assert summaries["grep_selective_read"]["uses_repo_map"] is False
    assert summaries["grep_selective_read"]["repo_map_sha256"] is None
    assert summaries["map_selective_read"]["repo_map_sha256"] == bundle.repo_map_sha256
    assert summaries["map_plus_selector"]["repo_map_sha256"] == bundle.repo_map_sha256

    # Check every row has all required metric fields, null tokens/cost in fixture mode, and valid pinned receipts
    for row in report["rows"]:
        assert REQUIRED_METRIC_FIELDS.issubset(row.keys())
        assert row["input_uncached_tokens"] is None
        assert row["input_cached_tokens"] is None
        assert row["output_tokens"] is None
        assert row["selector_tokens"] is None
        assert row["measured_cost"] is None
        for rc in row["receipts"]:
            src = bundle.sources[rc["source_id"]]
            assert rc["valid_span"] is True
            assert rc["commit"] == bundle.commit
            assert rc["submitted_text_sha256"] == src.sha256
            assert 0 <= rc["start"] < rc["end"] <= len(src.text)
            assert src.text[rc["start"] : rc["end"]] == rc["quoted_text"]
            assert rc["start_line"] >= 1
            assert rc["end_line"] >= rc["start_line"]

    # Offline summaries keep provider tokens & cost strictly null
    for arm_summary in summaries.values():
        assert arm_summary["total_measured_tokens"] is None
        assert arm_summary["tokens_per_success"] is None
        assert arm_summary["total_measured_cost_usd"] is None


def test_cheaper_baselines_win_on_specific_cases_and_failure_condition_exists() -> None:
    report = run_repomap(mode="fixture")
    by_case_arm = {(r["case_id"], r["arm"]): r for r in report["rows"]}

    # Case 01 (unique symbol): no-map grep wins with fewer chars & no map/selector overhead
    g1 = by_case_arm[("case_01_unique_symbol", "grep_selective_read")]
    m1 = by_case_arm[("case_01_unique_symbol", "map_selective_read")]
    s1 = by_case_arm[("case_01_unique_symbol", "map_plus_selector")]
    assert g1["outcome"] == "correct_evidence"
    assert g1["downstream_context_chars"] < m1["downstream_context_chars"]
    assert g1["downstream_context_chars"] < s1["downstream_context_chars"]

    # Case 04 (legacy fee override): cheaper baselines succeed while selector fixture replay hits decoy
    m4 = by_case_arm[("case_04_enterprise_fee_override", "map_selective_read")]
    s4 = by_case_arm[("case_04_enterprise_fee_override", "map_plus_selector")]
    assert m4["outcome"] == "correct_evidence"
    assert s4["outcome"] == "wrong_evidence_valid_span"
    assert s4["valid_span"] is True
    assert s4["right_evidence"] is False


def test_always_abstain_never_scores_as_success_and_tokens_per_success() -> None:
    _bundle, gold = load_fixture_bundle()

    # All-abstain dummy rows must yield 0.0 recall and 0.0 coverage on cited cases
    all_abstain_rows = [
        MetricRow(
            case_id=cid,
            arm="dummy_abstain",
            mode="fixture_replay",
            model="dummy",
            version="v0",
            outcome="correct_abstention" if g["expected_status"] == "abstain" else "false_abstention",
            valid_span=None,
            right_evidence=False,
            abstained=True,
            end_to_end_ms=1.0,
            tool_calls=1,
            input_uncached_tokens=None,
            input_cached_tokens=None,
            output_tokens=None,
            selector_tokens=100,
            measured_cost=0.000003,
        )
        for cid, g in gold.items()
    ]
    summary = summarize_arm("dummy_abstain", all_abstain_rows, gold)
    assert summary.evidence_recall == 0.0
    assert summary.coverage == 0.0
    assert summary.abstention_accuracy == 1.0
    assert summary.total_measured_tokens == 600
    assert summary.tokens_per_success == 600.0  # 600 total tokens / 1 success (abstain case)

    # Zero successes -> tokens_per_success must be None (undefined)
    zero_success_rows = [
        MetricRow(
            case_id="case_01_unique_symbol",
            arm="dummy_zero",
            mode="live",
            model="dummy",
            version="v0",
            outcome="false_abstention",
            valid_span=None,
            right_evidence=False,
            abstained=True,
            end_to_end_ms=1.0,
            tool_calls=1,
            input_uncached_tokens=None,
            input_cached_tokens=None,
            output_tokens=None,
            selector_tokens=250,
            measured_cost=0.0000075,
        )
    ]
    zero_summary = summarize_arm("dummy_zero", zero_success_rows, gold)
    assert zero_summary.total_measured_tokens == 250
    assert zero_summary.tokens_per_success is None
