"""Data models for repo-map-evidence receipts, benchmark rows, and arm summaries."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any


@dataclass(frozen=True)
class SourceFile:
    """Immutable pinned source file from the synthetic repository."""

    source_id: str
    repo: str
    commit: str
    path: str
    sha256: str
    text: str


@dataclass(frozen=True)
class EvidenceReceipt:
    """Auditable span receipt grounded in Unicode code-point offsets."""

    source_id: str
    repo: str
    commit: str
    path: str
    submitted_text_sha256: str
    start: int
    end: int
    start_line: int | None
    end_line: int | None
    quoted_text: str
    status: str
    valid_span: bool
    validation_error: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class MetricRow:
    """Per-case, per-arm metric record following the shared benchmark schema.

    Provider token counts and billing fields remain None (null) when not measured
    by a live provider response; character counts are tracked separately and never
    equated with billed tokens.
    """

    case_id: str
    arm: str
    mode: str
    model: str | None
    version: str | None
    outcome: str
    valid_span: bool | None
    right_evidence: bool
    abstained: bool
    end_to_end_ms: float
    tool_calls: int
    input_uncached_tokens: int | None
    input_cached_tokens: int | None
    output_tokens: int | None
    selector_tokens: int | None
    measured_cost: float | None
    # Additional audit & context-accounting fields (explicitly separate from billed tokens)
    provider_latency_ms: float | None = None
    repo_map_sha256: str | None = None
    repo_map_chars: int = 0
    files_read: list[str] = field(default_factory=list)
    additional_file_reads: int = 0
    downstream_context_chars: int = 0
    selector_input_chars: int | None = None
    receipts: list[EvidenceReceipt] = field(default_factory=list)
    evidence_receipts: list[EvidenceReceipt] = field(default_factory=list)
    api_status: str | None = None
    diagnostics_note: str | None = None
    error_message: str | None = None

    def to_dict(self) -> dict[str, Any]:
        data = asdict(self)
        data["receipts"] = [r.to_dict() for r in self.receipts]
        data["evidence_receipts"] = [r.to_dict() for r in self.evidence_receipts]
        return data
