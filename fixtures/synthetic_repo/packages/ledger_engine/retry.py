"""Ledger posting retry policy and dead-letter routing."""

from dataclasses import dataclass


@dataclass(frozen=True)
class RetryPolicy:
    """Authoritative ledger posting retry policy (not billing webhooks)."""

    max_attempts: int = 5
    base_delay_seconds: int = 3
    max_backoff_seconds: int = 45
    jitter_ratio: float = 0.2
    on_exhausted: str = "route_to_ledger_dead_letter_queue_and_freeze_batch"


def compute_posting_backoff(attempt: int, policy: RetryPolicy) -> int | None:
    """Compute bounded exponential backoff for ledger posting retries.

    After 5 failed attempts (45s max backoff), the entry routes to
    `ledger_dead_letter_queue` and freezes the posting batch for operator review.
    """
    if attempt >= policy.max_attempts:
        return None
    delay = policy.base_delay_seconds * (2 ** max(0, attempt - 1))
    return min(delay, policy.max_backoff_seconds)
