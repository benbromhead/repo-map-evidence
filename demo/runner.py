"""Benchmark runner and terminal/JSON reporter for `repomap`."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .baselines import (
    load_fixture_bundle,
    run_grep_selective_read,
    run_map_plus_selector,
    run_map_selective_read,
)
from .lanius_client import DEFAULT_MAX_CALLS, DEFAULT_MODEL, LaniusExtractClient
from .metrics import ArmSummary, summarize_arm
from .models import MetricRow

ARMS_ORDER = ("grep_selective_read", "map_selective_read", "map_plus_selector")


def run_repomap(
    mode: str = "fixture",
    fixtures_dir: Path | None = None,
    case_ids: list[str] | None = None,
    max_calls: int = DEFAULT_MAX_CALLS,
    model: str = DEFAULT_MODEL,
    effort: str = "auto",
) -> dict[str, Any]:
    """Execute all three arms on the pinned synthetic repo and return structured results."""
    if mode not in {"fixture", "live"}:
        raise ValueError(f"Unsupported mode {mode!r}; expected 'fixture' or 'live'")

    bundle, gold_labels = load_fixture_bundle(fixtures_dir)
    selected_cases = bundle.cases
    if case_ids:
        wanted = set(case_ids)
        selected_cases = [c for c in bundle.cases if c["case_id"] in wanted]
        if not selected_cases:
            raise ValueError(f"No matching case_ids found for {sorted(wanted)}")

    live_client: LaniusExtractClient | None = None
    if mode == "live":
        live_client = LaniusExtractClient(model=model, effort=effort, max_calls=max_calls)
        live_client.check_budget(len(selected_cases))

    rows: list[MetricRow] = []
    for case in selected_cases:
        gold = gold_labels[case["case_id"]]
        rows.append(run_grep_selective_read(bundle, case, gold))
        rows.append(run_map_selective_read(bundle, case, gold))
        rows.append(run_map_plus_selector(bundle, case, gold, mode=mode, live_client=live_client))

    summaries: dict[str, ArmSummary] = {
        arm: summarize_arm(arm, rows, gold_labels) for arm in ARMS_ORDER
    }

    # Verify shared-map invariant across the two comparable map arms
    map_read_sha = summaries["map_selective_read"].repo_map_sha256
    map_sel_sha = summaries["map_plus_selector"].repo_map_sha256
    grep_sha = summaries["grep_selective_read"].repo_map_sha256
    if map_read_sha is None or map_read_sha != map_sel_sha:
        raise RuntimeError("Shared repo map checksum invariant violated across map arms")
    if grep_sha is not None:
        raise RuntimeError("No-map grep baseline must not load repo_map.txt")

    return {
        "variant": "repomap",
        "mode": mode,
        "replay_label": "synthetic_fixture_replay" if mode == "fixture" else "live_api_run",
        "live_api_run": mode == "live",
        "run_timestamp_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "controlled_condition": (
            "Same pinned synthetic repo revision, task set, candidate shortlist logic across map arms, "
            "and hand-labelled ground truth. No downstream coding LLM is run in this offline benchmark."
        ),
        "fixture": {
            "fixture_id": bundle.fixture_id,
            "repo": bundle.repo,
            "commit": bundle.commit,
            "line_ending_policy": bundle.line_ending_policy,
            "repo_map_path": bundle.repo_map_path,
            "repo_map_sha256": bundle.repo_map_sha256,
            "repo_map_chars": len(bundle.repo_map_text),
            "n_cases": len(selected_cases),
        },
        "invariants": {
            "shared_map_checksum_identical_across_map_arms": map_read_sha == map_sel_sha,
            "no_map_baseline_reported_separately": grep_sha is None,
        },
        "arm_summaries": {arm: summaries[arm].to_dict() for arm in ARMS_ORDER},
        "rows": [r.to_dict() for r in rows],
    }


def format_terminal_report(report: dict[str, Any]) -> str:
    """Format a concise, transparent terminal report with sample success & failure receipts."""
    fixture = report["fixture"]
    is_fixture = not report["live_api_run"]
    lines: list[str] = []

    if is_fixture:
        lines.append("=== repo-map-evidence :: repomap [SYNTHETIC FIXTURE REPLAY] ===")
        lines.append("Live API: not run (offline fixture replay; provider tokens and costs are null)")
    else:
        lines.append("=== repo-map-evidence :: repomap [LIVE API RUN] ===")
        lines.append("Live API: executed via Lanius POST /v1/extract")

    lines.append(
        f"Pinned repo: {fixture['repo']} @ {fixture['commit'][:12]} "
        f"(cases={fixture['n_cases']}, line_endings=LF)"
    )
    lines.append(
        f"Shared map : {fixture['repo_map_path']} "
        f"(sha256={fixture['repo_map_sha256'][:16]}..., chars={fixture['repo_map_chars']}; "
        f"identical in map_selective_read & map_plus_selector; omitted in grep_selective_read)"
    )
    lines.append("")
    lines.append("Arm Summary (chars are NOT billed tokens; null = unmeasured in offline replay):")
    header = (
        f"{'Arm':<22} {'Map?':<5} {'OK':<6} {'Recall':<7} {'Cov':<6} "
        f"{'WrongV':<7} {'Abst':<6} {'Reads':<6} {'DownChars':<10} {'SelInChars':<11} {'MeasTok':<8} {'CostUSD':<8}"
    )
    lines.append(header)
    lines.append("-" * len(header))

    for arm in ARMS_ORDER:
        s = report["arm_summaries"][arm]
        ok_str = f"{s['correct_evidence_count'] + s['correct_abstention_count']}/{s['n_cases']}"
        rec_str = f"{s['evidence_recall']:.2f}" if s["evidence_recall"] is not None else "n/a"
        cov_str = f"{s['coverage']:.2f}" if s["coverage"] is not None else "n/a"
        abst_str = f"{s['abstention_accuracy']:.2f}" if s["abstention_accuracy"] is not None else "n/a"
        sel_str = str(s["total_selector_input_chars"]) if s["total_selector_input_chars"] is not None else "-"
        tok_str = str(s["total_measured_tokens"]) if s["total_measured_tokens"] is not None else "null"
        cost_str = f"{s['total_measured_cost_usd']:.6f}" if s["total_measured_cost_usd"] is not None else "null"
        lines.append(
            f"{arm:<22} {('yes' if s['uses_repo_map'] else 'no'):<5} {ok_str:<6} {rec_str:<7} {cov_str:<6} "
            f"{s['wrong_evidence_valid_span_count']:<7} {abst_str:<6} {s['total_additional_file_reads']:<6} "
            f"{s['total_downstream_context_chars']:<10} {sel_str:<11} {tok_str:<8} {cost_str:<8}"
        )

    lines.append("")
    lines.append("Per-Case Outcomes (reads / downstream_chars / outcome):")
    by_case: dict[str, dict[str, dict[str, Any]]] = {}
    for row in report["rows"]:
        by_case.setdefault(row["case_id"], {})[row["arm"]] = row

    for case_id, arms_map in by_case.items():
        g = arms_map["grep_selective_read"]
        m = arms_map["map_selective_read"]
        s = arms_map["map_plus_selector"]
        lines.append(f"  {case_id}:")
        lines.append(
            f"    grep_selective_read : {g['outcome']:<26} reads={g['additional_file_reads']} "
            f"down_chars={g['downstream_context_chars']}"
        )
        lines.append(
            f"    map_selective_read  : {m['outcome']:<26} reads={m['additional_file_reads']} "
            f"down_chars={m['downstream_context_chars']}"
        )
        lines.append(
            f"    map_plus_selector   : {s['outcome']:<26} reads={s['additional_file_reads']} "
            f"down_chars={s['downstream_context_chars']} sel_in_chars={s['selector_input_chars']}"
        )

    # Highlight one verified success receipt (Unicode code points) + one failure condition receipt
    lines.append("")
    lines.append("Sample Verified Receipt (Success — Unicode code-point offsets):")
    sample_ok = next(
        (
            r
            for r in report["rows"]
            if r["case_id"] == "case_05_jpy_holiday_unicode"
            and r["arm"] == "map_plus_selector"
            and r["receipts"]
        ),
        None,
    )
    if sample_ok is not None:
        rc = sample_ok["receipts"][0]
        lines.append(
            f"  case={sample_ok['case_id']} arm={sample_ok['arm']} "
            f"valid_span={sample_ok['valid_span']} right_evidence={sample_ok['right_evidence']} "
            f"outcome={sample_ok['outcome']}"
        )
        lines.append(
            f"  path={rc['path']} commit={rc['commit'][:12]} sha256={rc['submitted_text_sha256'][:16]}..."
        )
        lines.append(
            f"  code_points=[{rc['start']}, {rc['end']}) lines=L{rc['start_line']}-L{rc['end_line']}"
        )
        lines.append(f"  quote={rc['quoted_text']!r}")

    lines.append("")
    lines.append("Sample Failure Receipt (Valid slice != Right evidence):")
    sample_fail = next(
        (
            r
            for r in report["rows"]
            if r["outcome"] == "wrong_evidence_valid_span"
            and r["arm"] == "map_plus_selector"
            and r["receipts"]
        ),
        None,
    ) or next(
        (r for r in report["rows"] if r["outcome"] == "wrong_evidence_valid_span" and r["receipts"]),
        None,
    )
    if sample_fail is not None:
        rc = sample_fail["receipts"][0]
        lines.append(
            f"  case={sample_fail['case_id']} arm={sample_fail['arm']} "
            f"valid_span={sample_fail['valid_span']} right_evidence={sample_fail['right_evidence']} "
            f"outcome={sample_fail['outcome']}"
        )
        lines.append(
            f"  path={rc['path']} commit={rc['commit'][:12]} sha256={rc['submitted_text_sha256'][:16]}..."
        )
        lines.append(
            f"  code_points=[{rc['start']}, {rc['end']}) lines=L{rc['start_line']}-L{rc['end_line']}"
        )
        lines.append(f"  quote={rc['quoted_text']!r}")

    return "\n".join(lines)
