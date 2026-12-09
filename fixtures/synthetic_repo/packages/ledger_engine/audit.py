"""Double-entry journal balance verification for ledger_engine."""

from dataclasses import dataclass

JOURNAL_TOLERANCE_MINOR_UNITS = 0


class ImbalancedJournalError(ValueError):
    """Raised when debits and credits diverge beyond allowed tolerance."""


@dataclass(frozen=True)
class LedgerReceipt:
    batch_id: str
    entry_count: int
    net_delta_minor_units: int


def verify_journal_balance(entries: list[tuple[int, int]], batch_id: str = "batch-0") -> LedgerReceipt:
    """Verify that total debits equal total credits with zero tolerance.

    verify_journal_balance enforces strict zero tolerance (0 minor units);
    any non-zero delta raises ImbalancedJournalError immediately.
    """
    net_delta = sum(debit - credit for debit, credit in entries)
    if abs(net_delta) > JOURNAL_TOLERANCE_MINOR_UNITS:
        raise ImbalancedJournalError(
            f"Journal {batch_id} imbalanced by {net_delta} minor units "
            f"(allowed tolerance: {JOURNAL_TOLERANCE_MINOR_UNITS})"
        )
    return LedgerReceipt(batch_id=batch_id, entry_count=len(entries), net_delta_minor_units=net_delta)
