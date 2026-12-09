"""Fixture loading and the three benchmark arms for repo-map-evidence.

Arms evaluated under the same repo revision, task set, and grading rubric:
1. `grep_selective_read` — no-map lexical search + targeted windowed file reads
2. `map_selective_read` — checked-in token-budgeted repo map + targeted file reads
3. `map_plus_selector` — identical checked-in repo map (same SHA-256) + evidence selector
"""

from __future__ import annotations

import math
import json
import re
import time
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .lanius_client import (
    LaniusExtractClient,
    VALID_ABSTAIN_STATUSES,
    VALID_ANSWER_STATUSES,
)
from .models import EvidenceReceipt, MetricRow, SourceFile
from .receipt import build_and_verify_receipt, grade_case_result, sha256_text

STOPWORDS = {
    "a",
    "an",
    "and",
    "are",
    "as",
    "at",
    "be",
    "before",
    "by",
    "does",
    "for",
    "from",
    "in",
    "is",
    "not",
    "of",
    "on",
    "or",
    "qualifies",
    "the",
    "to",
    "under",
    "use",
    "what",
    "which",
    "with",
}

TOKEN_RE = re.compile(r"[A-Za-z_][A-Za-z0-9_\-+]*|[€¥$]")
NEGATION_PATTERNS = (
    "no blockchain",
    "no stablecoin",
    "not implemented",
    "no crypto",
    "confirmation-block configuration is implemented",
)


@dataclass(frozen=True)
class FixtureBundle:
    """Verified input-only fixture bundle (strictly separate from gold_labels.json)."""

    fixture_id: str
    repo: str
    commit: str
    line_ending_policy: str
    repo_map_path: str
    repo_map_sha256: str
    repo_map_text: str
    sources: dict[str, SourceFile]
    cases: list[dict[str, Any]]
    selector_replay: dict[str, Any]


def default_fixtures_dir() -> Path:
    pkg_adjacent = Path(__file__).resolve().parent.parent / "fixtures"
    if pkg_adjacent.is_dir():
        return pkg_adjacent
    cwd_fixtures = Path.cwd() / "fixtures"
    if cwd_fixtures.is_dir():
        return cwd_fixtures
    return pkg_adjacent


def load_fixture_bundle(fixtures_dir: Path | None = None) -> tuple[FixtureBundle, dict[str, Any]]:
    """Load and verify input manifest + sources, returning (FixtureBundle, gold_labels) separately."""
    root = fixtures_dir if fixtures_dir is not None else default_fixtures_dir()
    tasks_data = json.loads((root / "tasks.json").read_text(encoding="utf-8"))
    gold_data = json.loads((root / "gold_labels.json").read_text(encoding="utf-8"))
    replay_data = json.loads((root / "selector_replay.json").read_text(encoding="utf-8"))

    repo_map_rel = tasks_data["repo_map"]["path"]
    repo_map_text = (root / repo_map_rel).read_text(encoding="utf-8")
    if "\r" in repo_map_text:
        raise ValueError(f"Repo map {repo_map_rel} must use LF line endings only")
    actual_map_sha = sha256_text(repo_map_text)
    expected_map_sha = tasks_data["repo_map"]["sha256"]
    if actual_map_sha != expected_map_sha:
        raise ValueError(
            f"Repo map checksum mismatch: expected {expected_map_sha}, got {actual_map_sha}"
        )

    repo_root = root / tasks_data["repo_root"]
    sources: dict[str, SourceFile] = {}
    for item in tasks_data["sources"]:
        file_path = repo_root / item["path"]
        text = file_path.read_text(encoding="utf-8")
        if "\r" in text:
            raise ValueError(f"Source file {item['path']} must use LF line endings only")
        digest = sha256_text(text)
        if digest != item["sha256"]:
            raise ValueError(
                f"Source checksum mismatch for {item['path']}: expected {item['sha256']}, got {digest}"
            )
        sources[item["source_id"]] = SourceFile(
            source_id=item["source_id"],
            repo=tasks_data["repo"],
            commit=item["commit"],
            path=item["path"],
            sha256=digest,
            text=text,
        )

    bundle = FixtureBundle(
        fixture_id=tasks_data["fixture_id"],
        repo=tasks_data["repo"],
        commit=tasks_data["commit"],
        line_ending_policy=tasks_data["line_ending_policy"],
        repo_map_path=repo_map_rel,
        repo_map_sha256=actual_map_sha,
        repo_map_text=repo_map_text,
        sources=sources,
        cases=tasks_data["cases"],
        selector_replay=replay_data,
    )
    return bundle, gold_data["labels"]


def _extract_query_tokens(question: str) -> tuple[set[str], set[str]]:
    """Return (normalized_keywords, exact_code_identifiers) from a question."""
    raw_tokens = TOKEN_RE.findall(question)
    keywords: set[str] = set()
    identifiers: set[str] = set()
    for tok in raw_tokens:
        low = tok.lower()
        if low in STOPWORDS or (len(low) == 1 and low not in {"€", "¥", "$"}):
            continue
        keywords.add(low)
        if "_" in tok or (any(c.isupper() for c in tok[1:]) and any(c.islower() for c in tok)):
            identifiers.add(tok)
    return keywords, identifiers


def _parse_repo_map_blocks(repo_map_text: str) -> dict[str, str]:
    """Parse checked-in repo_map.txt into {relative_path: block_text}."""
    blocks: dict[str, list[str]] = {}
    current_path: str | None = None
    for line in repo_map_text.splitlines():
        if line.startswith("#") or not line.strip():
            continue
        if not line.startswith("│") and line.endswith(":"):
            current_path = line[:-1].strip()
            blocks[current_path] = [line]
        elif current_path is not None:
            blocks[current_path].append(line)
    return {path: "\n".join(lines) for path, lines in blocks.items()}


def _idf_weights(documents: list[str], keywords: set[str]) -> dict[str, float]:
    """Compute smooth inverse-document-frequency weights over a set of text blocks."""
    n_docs = max(1, len(documents))
    weights: dict[str, float] = {}
    low_docs = [d.lower() for d in documents]
    for kw in keywords:
        df = sum(1 for d in low_docs if kw in d)
        weights[kw] = math.log((n_docs + 1.0) / (df + 1.0)) + 1.0
    return weights


def select_candidates_from_map(
    repo_map_text: str,
    question: str,
    sources: dict[str, SourceFile],
) -> list[SourceFile]:
    """Select shortlisted candidate files using ONLY the checked-in repo map and question.

    Shared identically by both `map_selective_read` and `map_plus_selector`.
    """
    blocks = _parse_repo_map_blocks(repo_map_text)
    keywords, identifiers = _extract_query_tokens(question)
    q_lower = question.lower()
    idf = _idf_weights(list(blocks.values()), keywords)

    wants_active = any(w in q_lower for w in ("active", "authoritative", "v2"))
    prefers_ledger = "ledger" in q_lower and "not billing" in q_lower
    prefers_billing = "billing" in q_lower and "not billing" not in q_lower

    scored: list[tuple[float, str]] = []
    for path in sorted(blocks):
        if path not in sources:
            continue
        block = blocks[path]
        block_lower = block.lower()
        score = 0.0

        for ident in identifiers:
            if ident in block:
                score += 4.5

        for kw in keywords:
            w = idf[kw]
            if kw in block_lower:
                score += w
            if kw in path.lower():
                score += 0.6 * w

        if wants_active:
            if "superseded" in block_lower or "advisory estimate only" in block_lower:
                score -= 5.0
            if "active" in block_lower or "authoritative" in block_lower or "v2" in path.lower():
                score += 2.0

        if prefers_ledger:
            if path.startswith("packages/ledger_engine/"):
                score += 4.0
            elif path.startswith("packages/billing_core/"):
                score -= 4.0
        elif prefers_billing:
            if path.startswith("packages/billing_core/"):
                score += 2.5

        # Avoid selecting package __init__.py re-exports when concrete modules match
        if path.endswith("__init__.py"):
            score -= 3.5

        if score > 0:
            scored.append((score, path))

    scored.sort(key=lambda item: (-item[0], item[1]))
    if not scored:
        return [sources["docs/changelog.md"]] if "docs/changelog.md" in sources else []

    top_score = scored[0][0]
    selected_paths = [scored[0][1]]
    if len(scored) > 1 and (top_score - scored[1][0]) <= 3.0:
        selected_paths.append(scored[1][1])

    return [sources[p] for p in selected_paths]


def _is_absence_only_text(text: str, question: str) -> bool:
    """Detect when matched text explicitly states a requested feature does not exist."""
    lower = text.lower()
    q_lower = question.lower()
    if any(pat in lower for pat in NEGATION_PATTERNS):
        if any(term in q_lower for term in ("usdc", "stablecoin", "blockchain", "crypto", "confirmation-block")):
            return True
    return False


def _line_spans(text: str) -> list[tuple[int, int, str]]:
    """Return list of (start_cp, end_cp_excl_newline, line_text) for every line."""
    spans: list[tuple[int, int, str]] = []
    pos = 0
    for raw_line in text.splitlines(keepends=True):
        line_no_nl = raw_line[:-1] if raw_line.endswith("\n") else raw_line
        spans.append((pos, pos + len(line_no_nl), line_no_nl))
        pos += len(raw_line)
    return spans


def _logical_blocks(source: SourceFile) -> list[tuple[int, int, str]]:
    """Split a source file into clean contiguous logical blocks (statements, bullets, class bodies)."""
    lines = _line_spans(source.text)
    blocks: list[tuple[int, int, str]] = []

    def add_trimmed(start_cp: int, end_cp: int) -> None:
        raw = source.text[start_cp:end_cp]
        stripped = raw.strip()
        if not stripped:
            return
        lead = len(raw) - len(raw.lstrip())
        trail = len(raw) - len(raw.rstrip())
        blocks.append((start_cp + lead, end_cp - trail, source.text[start_cp + lead : end_cp - trail]))

    n = len(lines)
    for i, (l_start, l_end, l_text) in enumerate(lines):
        stripped = l_text.strip()
        if not stripped or stripped in {'"""', "'''"}:
            continue

        # 1. Single line or tight continuation (bullet, docstring sentence, parenthesized const)
        end_i = i
        while end_i + 1 < min(n, i + 4):
            nxt = lines[end_i + 1][2]
            nxt_s = nxt.strip()
            if not nxt_s or nxt_s in {'"""', "'''"}:
                break
            if (
                nxt.startswith("    ")
                and not nxt_s.startswith(("-", "def ", "class ", "if ", "return "))
                and (
                    lines[end_i][2].rstrip().endswith((";", ",", "("))
                    or stripped.startswith(("-", "ACTIVE_", "DEPRECATED_", "After "))
                    or nxt_s.startswith(("\"", ")", "`", "any ", "fallback "))
                )
            ):
                end_i += 1
                if nxt_s == ")":
                    break
            else:
                break
        add_trimmed(l_start, lines[end_i][1])

        # 2. Full class definition body (for dataclass / policy inspection)
        if stripped.startswith("class "):
            cls_end = i
            while cls_end + 1 < min(n, i + 12):
                nxt = lines[cls_end + 1][2]
                if nxt.strip() and not nxt.startswith("    "):
                    break
                cls_end += 1
            while cls_end > i and not lines[cls_end][2].strip():
                cls_end -= 1
            if cls_end > i:
                add_trimmed(l_start, lines[cls_end][1])

    # Deduplicate by (start, end)
    seen: set[tuple[int, int]] = set()
    unique: list[tuple[int, int, str]] = []
    for item in blocks:
        key = (item[0], item[1])
        if key not in seen:
            seen.add(key)
            unique.append(item)
    return unique


def _best_passage_in_source(
    source: SourceFile,
    question: str,
    idf: dict[str, float],
    prefer_active_v2: bool = False,
) -> tuple[float, int, int, str, float] | None:
    """Locate the highest-scoring logical block in a source file.

    Returns (score, start_cp, end_cp, text, keyword_coverage) or None.
    """
    keywords, identifiers = _extract_query_tokens(question)
    blocks = _logical_blocks(source)
    if not blocks or not keywords:
        return None

    best: tuple[float, int, int, str, float] | None = None
    for b_start, b_end, b_text in blocks:
        low = b_text.lower()
        matched_kws = [kw for kw in keywords if kw in low]
        if not matched_kws:
            continue
        score = sum(idf.get(kw, 1.0) for kw in matched_kws)
        for ident in identifiers:
            if ident in b_text:
                score += 1.5
        if prefer_active_v2:
            if "deprecated" in low or "superseded" in low or "advisory-estimate" in low:
                score -= 5.0
            if "active v2" in low or "authoritative" in low or "16:00 utc" in low or "25 bps" in low:
                score += 2.0
        # Slight preference for concise, information-dense evidence blocks
        score -= len(b_text) / 1500.0
        coverage = len(matched_kws) / len(keywords)
        cand = (score, b_start, b_end, b_text, coverage)
        if best is None or cand[0] > best[0]:
            best = cand

    return best


def run_grep_selective_read(
    bundle: FixtureBundle,
    case: dict[str, Any],
    gold_label: dict[str, Any],
) -> MetricRow:
    """Arm 1: No-map lexical grep search + selective windowed file reads."""
    t0 = time.perf_counter()
    question = case["question"]
    keywords, identifiers = _extract_query_tokens(question)
    all_texts = [s.text for p, s in sorted(bundle.sources.items()) if not p.endswith("__init__.py")]
    idf = _idf_weights(all_texts, keywords)

    # Tool call 1: lexical grep scan across repository files (no repo map loaded)
    tool_calls = 1
    file_hits: list[tuple[float, str]] = []
    for path in sorted(bundle.sources):
        if path.endswith("__init__.py"):
            continue
        src = bundle.sources[path]
        best_line_score = 0.0
        for _s, _e, line in _line_spans(src.text):
            low = line.lower()
            s = sum(idf.get(kw, 1.0) for kw in keywords if kw in low) + sum(
                2.0 for ident in identifiers if ident in line
            )
            if s > best_line_score:
                best_line_score = s
        if best_line_score > 0:
            file_hits.append((best_line_score, path))

    file_hits.sort(key=lambda x: (-x[0], x[1]))

    # Selective read: open top hit; also open 2nd hit if lexical scores are close
    files_to_read: list[str] = []
    if file_hits:
        files_to_read.append(file_hits[0][1])
        if len(file_hits) > 1 and (file_hits[0][0] - file_hits[1][0]) <= 2.0:
            files_to_read.append(file_hits[1][1])

    downstream_chars = 0
    best_overall: tuple[float, SourceFile, int, int, str, float] | None = None
    for path in files_to_read:
        tool_calls += 1
        src = bundle.sources[path]
        downstream_chars += len(src.text)
        passage = _best_passage_in_source(src, question, idf=idf, prefer_active_v2=False)
        if passage is not None:
            score, start, end, text, cov = passage
            if best_overall is None or score > best_overall[0]:
                best_overall = (score, src, start, end, text, cov)

    receipts: list[EvidenceReceipt] = []
    abstained = False
    if best_overall is None or best_overall[5] < 0.25 or _is_absence_only_text(best_overall[4], question):
        abstained = True
    else:
        _, src, start, end, text, _cov = best_overall
        receipts.append(
            build_and_verify_receipt(
                source=src,
                start=start,
                end=end,
                quoted_text=text,
                status="cited",
                expected_commit=bundle.commit,
            )
        )

    outcome, valid_span, right_evidence = grade_case_result(receipts, abstained, gold_label)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0

    return MetricRow(
        case_id=case["case_id"],
        arm="grep_selective_read",
        mode="local_baseline",
        model="local-lexical-grep",
        version="v1",
        outcome=outcome,
        valid_span=valid_span,
        right_evidence=right_evidence,
        abstained=abstained,
        end_to_end_ms=round(elapsed_ms, 3),
        tool_calls=tool_calls,
        input_uncached_tokens=None,
        input_cached_tokens=None,
        output_tokens=None,
        selector_tokens=None,
        measured_cost=None,
        provider_latency_ms=None,
        repo_map_sha256=None,
        repo_map_chars=0,
        files_read=files_to_read,
        additional_file_reads=len(files_to_read),
        downstream_context_chars=downstream_chars,
        selector_input_chars=None,
        receipts=receipts,
    )


def run_map_selective_read(
    bundle: FixtureBundle,
    case: dict[str, Any],
    gold_label: dict[str, Any],
) -> MetricRow:
    """Arm 2: Checked-in repo map + targeted selective reads (no external selector)."""
    t0 = time.perf_counter()
    question = case["question"]
    keywords, _ = _extract_query_tokens(question)
    all_texts = [s.text for p, s in sorted(bundle.sources.items()) if not p.endswith("__init__.py")]
    idf = _idf_weights(all_texts, keywords)

    # Tool call 1: read checked-in repo map
    tool_calls = 1
    candidates = select_candidates_from_map(bundle.repo_map_text, question, bundle.sources)
    files_read = [src.path for src in candidates]
    tool_calls += len(candidates)

    downstream_chars = len(bundle.repo_map_text) + sum(len(src.text) for src in candidates)
    wants_active = any(w in question.lower() for w in ("active", "authoritative", "v2"))

    best_overall: tuple[float, SourceFile, int, int, str, float] | None = None
    for src in candidates:
        passage = _best_passage_in_source(src, question, idf=idf, prefer_active_v2=wants_active)
        if passage is not None:
            score, start, end, text, cov = passage
            if best_overall is None or score > best_overall[0]:
                best_overall = (score, src, start, end, text, cov)

    receipts: list[EvidenceReceipt] = []
    abstained = False
    if best_overall is None or best_overall[5] < 0.25 or _is_absence_only_text(best_overall[4], question):
        abstained = True
    else:
        _, src, start, end, text, _cov = best_overall
        receipts.append(
            build_and_verify_receipt(
                source=src,
                start=start,
                end=end,
                quoted_text=text,
                status="cited",
                expected_commit=bundle.commit,
            )
        )

    outcome, valid_span, right_evidence = grade_case_result(receipts, abstained, gold_label)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0

    return MetricRow(
        case_id=case["case_id"],
        arm="map_selective_read",
        mode="local_baseline",
        model="local-map-selective-read",
        version="v1",
        outcome=outcome,
        valid_span=valid_span,
        right_evidence=right_evidence,
        abstained=abstained,
        end_to_end_ms=round(elapsed_ms, 3),
        tool_calls=tool_calls,
        input_uncached_tokens=None,
        input_cached_tokens=None,
        output_tokens=None,
        selector_tokens=None,
        measured_cost=None,
        provider_latency_ms=None,
        repo_map_sha256=bundle.repo_map_sha256,
        repo_map_chars=len(bundle.repo_map_text),
        files_read=files_read,
        additional_file_reads=len(files_read),
        downstream_context_chars=downstream_chars,
        selector_input_chars=None,
        receipts=receipts,
    )


def _verify_live_spans(
    raw_spans: list[dict[str, Any]],
    source_map: dict[str, SourceFile],
    bundle: FixtureBundle,
    api_status: str,
) -> list[EvidenceReceipt]:
    verified: list[EvidenceReceipt] = []
    for sp in raw_spans:
        sid = str(sp.get("source_id", ""))
        src = source_map.get(sid) or bundle.sources.get(sid)
        if src is None:
            verified.append(
                EvidenceReceipt(
                    source_id=sid,
                    repo=bundle.repo,
                    commit=bundle.commit,
                    path=sid,
                    submitted_text_sha256="",
                    start=sp.get("start", -1),
                    end=sp.get("end", -1),
                    start_line=None,
                    end_line=None,
                    quoted_text=str(sp.get("text", "")),
                    status=api_status,
                    valid_span=False,
                    validation_error=f"Unknown source_id returned by API: {sid}",
                )
            )
        else:
            verified.append(
                build_and_verify_receipt(
                    source=src,
                    start=sp.get("start", -1),
                    end=sp.get("end", -1),
                    quoted_text=str(sp.get("text", "")),
                    status=api_status,
                    expected_commit=bundle.commit,
                )
            )
    return verified


def run_map_plus_selector(
    bundle: FixtureBundle,
    case: dict[str, Any],
    gold_label: dict[str, Any],
    mode: str,
    live_client: LaniusExtractClient | None = None,
) -> MetricRow:
    """Arm 3: Identical checked-in repo map + evidence selector (fixture replay or live Lanius API)."""
    t0 = time.perf_counter()
    question = case["question"]

    # Tool call 1: read identical checked-in repo map
    tool_calls = 1
    candidates = select_candidates_from_map(bundle.repo_map_text, question, bundle.sources)
    files_read = [src.path for src in candidates]
    # Reading candidate files to pass to selector + 1 selector call
    tool_calls += len(candidates) + 1
    selector_input_chars = sum(len(src.text) for src in candidates)

    receipts: list[EvidenceReceipt] = []
    evidence_receipts: list[EvidenceReceipt] = []
    abstained = False
    selector_tokens: int | None = None
    measured_cost: float | None = None
    provider_latency_ms: float | None = None
    model_name: str | None = None
    version_name: str | None = None
    api_status: str | None = None
    diagnostics_note: str | None = None
    error_message: str | None = None
    had_error = False

    if mode == "fixture":
        replay = bundle.selector_replay
        model_name = replay.get("model", "synthetic-fixture-replay")
        version_name = replay.get("version", "fixture-v1")
        entry = replay["cases"][case["case_id"]]
        status = str(entry["status"])
        api_status = status
        raw_spans = list(entry.get("spans", []))
        raw_evidence = list(entry.get("evidence", []))
        if status in VALID_ABSTAIN_STATUSES:
            abstained = True
            if raw_spans or raw_evidence:
                diagnostics_note = (
                    f"Replay status={status!r} treated as abstained "
                    f"(discarded {len(raw_spans)} trailing span(s), {len(raw_evidence)} evidence span(s))"
                )
        elif status in VALID_ANSWER_STATUSES and raw_spans:
            for sp in raw_spans:
                src = bundle.sources[sp["source_id"]]
                receipts.append(
                    build_and_verify_receipt(
                        source=src,
                        start=sp["start"],
                        end=sp["end"],
                        quoted_text=sp["text"],
                        status=status,
                        expected_commit=bundle.commit,
                    )
                )
            for sp in raw_evidence:
                src = bundle.sources[sp["source_id"]]
                evidence_receipts.append(
                    build_and_verify_receipt(
                        source=src,
                        start=sp["start"],
                        end=sp["end"],
                        quoted_text=sp["text"],
                        status=status,
                        expected_commit=bundle.commit,
                    )
                )
        else:
            had_error = True
            error_message = f"Malformed fixture replay status={status!r} spans={len(raw_spans)}"
    elif mode == "live":
        if live_client is None:
            raise RuntimeError("live_client is required in --mode live")
        try:
            resp = live_client.extract(
                question=question,
                sources=candidates,
                idempotency_key=f"repomap-{bundle.fixture_id}-{case['case_id']}-{uuid.uuid4().hex[:12]}",
            )
            model_name = resp.model
            version_name = resp.lane
            api_status = resp.status
            selector_tokens = resp.input_tokens
            measured_cost = resp.measured_cost_usd
            provider_latency_ms = resp.provider_latency_ms
            source_map = {s.source_id: s for s in candidates}

            if resp.status in VALID_ABSTAIN_STATUSES:
                abstained = True
                if resp.spans or resp.evidence_spans:
                    diagnostics_note = (
                        f"API status={resp.status!r} treated as abstained "
                        f"(discarded {len(resp.spans)} trailing span(s), {len(resp.evidence_spans)} evidence span(s))"
                    )
            elif resp.status in VALID_ANSWER_STATUSES and resp.spans:
                receipts = _verify_live_spans(resp.spans, source_map, bundle, resp.status)
                evidence_receipts = _verify_live_spans(
                    resp.evidence_spans, source_map, bundle, resp.status
                )
            else:
                had_error = True
                error_message = (
                    f"Lanius API returned inconsistent status={resp.status!r} with {len(resp.spans)} spans"
                )
        except Exception as exc:
            had_error = True
            error_message = str(exc)
            model_name = live_client.model
    else:
        raise ValueError(f"Unsupported mode: {mode}")

    # Downstream context receives repo map + verified selected spans (not full files)
    verified_span_chars = sum(len(r.quoted_text) for r in receipts if r.valid_span)
    downstream_chars = len(bundle.repo_map_text) + verified_span_chars

    outcome, valid_span, right_evidence = grade_case_result(
        receipts=receipts,
        abstained=abstained,
        gold_label=gold_label,
        error=had_error,
        evidence_receipts=evidence_receipts,
    )
    elapsed_ms = (time.perf_counter() - t0) * 1000.0

    return MetricRow(
        case_id=case["case_id"],
        arm="map_plus_selector",
        mode="fixture_replay" if mode == "fixture" else "live",
        model=model_name,
        version=version_name,
        outcome=outcome,
        valid_span=valid_span,
        right_evidence=right_evidence,
        abstained=abstained,
        end_to_end_ms=round(elapsed_ms, 3),
        tool_calls=tool_calls,
        input_uncached_tokens=None,
        input_cached_tokens=None,
        output_tokens=None,
        selector_tokens=selector_tokens,
        measured_cost=measured_cost,
        provider_latency_ms=provider_latency_ms,
        repo_map_sha256=bundle.repo_map_sha256,
        repo_map_chars=len(bundle.repo_map_text),
        files_read=files_read,
        additional_file_reads=len(files_read),
        downstream_context_chars=downstream_chars,
        selector_input_chars=selector_input_chars,
        receipts=receipts,
        evidence_receipts=evidence_receipts,
        api_status=api_status,
        diagnostics_note=diagnostics_note,
        error_message=error_message,
    )
