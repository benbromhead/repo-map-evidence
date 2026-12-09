"""Outbound billing webhook retry configuration."""

from dataclasses import dataclass


@dataclass(frozen=True)
class RetryPolicy:
    """Billing webhook retry policy (separate from ledger posting retries)."""

    max_attempts: int = 3
    base_delay_seconds: int = 2
    max_backoff_seconds: int = 15
    on_exhausted: str = "mark_webhook_failed_and_alert"


def schedule_retry(attempt: int, policy: RetryPolicy) -> int | None:
    """Return delay in seconds for the next webhook attempt, or None if exhausted."""
    if attempt >= policy.max_attempts:
        return None
    delay = policy.base_delay_seconds * (2 ** max(0, attempt - 1))
    return min(delay, policy.max_backoff_seconds)
