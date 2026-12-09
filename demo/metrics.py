"""Per-arm metric aggregation adhering to the shared benchmark accounting schema."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any

from .models import MetricRow


@dataclass(frozen=True)
class ArmSummary:
    """Aggregated evaluation summary for a single benchmark arm."""

    arm: str
    uses_repo_map: bool
    repo_map_sha256: str | None
    n_cases: int
    cited_gold_cases: int
    abstain_gold_cases: int
    correct_evidence_count: int
    correct_abstention_count: int
    wrong_evidence_valid_span_count: int
    invalid_span_count: int
    false_abstention_count: int
    error_count: int
    overall_accuracy: float
    evidence_recall: float | None
    coverage: float | None
    abstention_accuracy: float | None
    total_tool_calls: int
    total_additional_file_reads: int
    mean_additional_file_reads: float
    total_downstream_context_chars: int
    total_selector_input_chars: int | None
    total_measured_tokens: int | None
    tokens_per_success: float | None
    total_measured_cost_usd: float | None
    local_end_to_end_ms_total: float
    provider_latency_ms_total: float | None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def summarize_arm(
    arm: str,
    rows: list[MetricRow],
    gold_labels: dict[str, Any],
) -> ArmSummary:
    """Compute exact per-arm summary metrics without equating chars with billed tokens."""
    arm_rows = [r for r in rows if r.arm == arm]
    n_cases = len(arm_rows)
    if n_cases == 0:
        raise ValueError(f"No metric rows found for arm {arm!r}")

    map_hashes = {r.repo_map_sha256 for r in arm_rows}
    if len(map_hashes) != 1:
        raise ValueError(f"Inconsistent repo_map_sha256 values within arm {arm!r}: {map_hashes}")
    repo_map_sha256 = next(iter(map_hashes))

    cited_gold = [r for r in arm_rows if gold_labels[r.case_id]["expected_status"] == "cited"]
    abstain_gold = [r for r in arm_rows if gold_labels[r.case_id]["expected_status"] == "abstain"]

    correct_evidence = sum(1 for r in arm_rows if r.outcome == "correct_evidence")
    correct_abstention = sum(1 for r in arm_rows if r.outcome == "correct_abstention")
    wrong_valid = sum(1 for r in arm_rows if r.outcome == "wrong_evidence_valid_span")
    invalid_span = sum(1 for r in arm_rows if r.outcome == "invalid_span")
    false_abstention = sum(1 for r in arm_rows if r.outcome == "false_abstention")
    errors = sum(1 for r in arm_rows if r.outcome == "error")

    successes = correct_evidence + correct_abstention
    overall_accuracy = successes / n_cases

    evidence_recall = (
        sum(1 for r in cited_gold if r.right_evidence) / len(cited_gold)
        if cited_gold
        else None
    )
    coverage = (
        sum(1 for r in cited_gold if r.valid_span is True and not r.abstained) / len(cited_gold)
        if cited_gold
        else None
    )
    abstention_accuracy = (
        sum(1 for r in abstain_gold if r.outcome == "correct_abstention") / len(abstain_gold)
        if abstain_gold
        else None
    )

    total_tool_calls = sum(r.tool_calls for r in arm_rows)
    total_reads = sum(r.additional_file_reads for r in arm_rows)
    total_downstream_chars = sum(r.downstream_context_chars for r in arm_rows)

    selector_chars_values = [r.selector_input_chars for r in arm_rows if r.selector_input_chars is not None]
    total_selector_input_chars = sum(selector_chars_values) if selector_chars_values else None

    # Sum measured provider tokens without double-counting; keep None if unmeasured
    measured_token_parts: list[int] = []
    for r in arm_rows:
        row_tokens = [
            v
            for v in (
                r.input_uncached_tokens,
                r.input_cached_tokens,
                r.output_tokens,
                r.selector_tokens,
            )
            if v is not None
        ]
        if row_tokens:
            measured_token_parts.append(sum(row_tokens))

    total_measured_tokens: int | None = sum(measured_token_parts) if measured_token_parts else None
    tokens_per_success: float | None = (
        round(total_measured_tokens / successes, 2)
        if (total_measured_tokens is not None and successes > 0)
        else None
    )

    cost_values = [r.measured_cost for r in arm_rows if r.measured_cost is not None]
    total_cost = round(sum(cost_values), 9) if cost_values else None

    provider_latencies = [r.provider_latency_ms for r in arm_rows if r.provider_latency_ms is not None]
    provider_latency_total = round(sum(provider_latencies), 3) if provider_latencies else None

    return ArmSummary(
        arm=arm,
        uses_repo_map=repo_map_sha256 is not None,
        repo_map_sha256=repo_map_sha256,
        n_cases=n_cases,
        cited_gold_cases=len(cited_gold),
        abstain_gold_cases=len(abstain_gold),
        correct_evidence_count=correct_evidence,
        correct_abstention_count=correct_abstention,
        wrong_evidence_valid_span_count=wrong_valid,
        invalid_span_count=invalid_span,
        false_abstention_count=false_abstention,
        error_count=errors,
        overall_accuracy=round(overall_accuracy, 4),
        evidence_recall=round(evidence_recall, 4) if evidence_recall is not None else None,
        coverage=round(coverage, 4) if coverage is not None else None,
        abstention_accuracy=round(abstention_accuracy, 4) if abstention_accuracy is not None else None,
        total_tool_calls=total_tool_calls,
        total_additional_file_reads=total_reads,
        mean_additional_file_reads=round(total_reads / n_cases, 2),
        total_downstream_context_chars=total_downstream_chars,
        total_selector_input_chars=total_selector_input_chars,
        total_measured_tokens=total_measured_tokens,
        tokens_per_success=tokens_per_success,
        total_measured_cost_usd=total_cost,
        local_end_to_end_ms_total=round(sum(r.end_to_end_ms for r in arm_rows), 3),
        provider_latency_ms_total=provider_latency_total,
    )
