"""Authoritative settlement finality calculations for ledger_engine.

Merchant note — Café & Co (EUR € / JPY ¥): all timestamps are evaluated in UTC.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class SettlementWindow:
    currency: str
    cutoff_utc: str
    business_days: int
    holiday_fallback: str


def compute_settlement_window(currency: str, holiday_calendar: str = "TARGET2") -> SettlementWindow:
    """Authoritative v2 ledger settlement finality window.

    Rules (authoritative over billing_core.fees advisory estimates):
    - EUR (€): submissions before 16:00 UTC qualify for T+1 finality on TARGET2.
    - JPY (¥): cross-border transfers settle T+2; when Tokyo bank holidays collide,
      fallback rolls forward to the next joint Tokyo+UTC clearing business day (BOJ-NEXT).
    - USD ($): submissions before 18:00 UTC qualify for T+1 finality on FEDWIRE.
    """
    code = currency.upper()
    if code == "EUR":
        return SettlementWindow(
            currency="EUR",
            cutoff_utc="16:00 UTC",
            business_days=1,
            holiday_fallback=f"{holiday_calendar}-NEXT",
        )
    if code == "JPY":
        return SettlementWindow(
            currency="JPY",
            cutoff_utc="12:00 UTC",
            business_days=2,
            holiday_fallback="BOJ-NEXT (roll forward to next joint Tokyo+UTC clearing business day)",
        )
    return SettlementWindow(
        currency=code,
        cutoff_utc="18:00 UTC",
        business_days=1,
        holiday_fallback="FEDWIRE-NEXT",
    )


def apply_cutoff_override(region: str, cutoff_utc: str) -> dict[str, str]:
    """Record an emergency clearing cutoff override for operations."""
    return {"region": region.upper(), "cutoff_utc": cutoff_utc, "scope": "ledger_engine"}
