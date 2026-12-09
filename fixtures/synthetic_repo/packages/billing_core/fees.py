"""Active v2 fee schedule and advisory settlement estimator for billing_core."""

from dataclasses import dataclass


@dataclass(frozen=True)
class FeeSchedule:
    region: str
    tier: str
    basis_points: int
    currency_symbol: str


# Active v2 billing policy — legacy enterprise fee overrides were removed in v2.
# All enterprise tier accounts now route through the standard 25 bps (0.25%) schedule.
ACTIVE_ENTERPRISE_RULE = (
    "Active v2 billing removed legacy enterprise overrides; "
    "all enterprise accounts use resolve_fee_schedule at 25 bps (0.25%) standard."
)


def resolve_fee_schedule(region: str, tier: str) -> FeeSchedule:
    """Return the active v2 fee schedule for a billing region and account tier."""
    symbols = {"EU": "€", "JP": "¥", "US": "$"}
    symbol = symbols.get(region.upper(), "$")
    if tier == "enterprise":
        return FeeSchedule(region=region.upper(), tier="enterprise", basis_points=25, currency_symbol=symbol)
    if tier == "growth":
        return FeeSchedule(region=region.upper(), tier="growth", basis_points=45, currency_symbol=symbol)
    return FeeSchedule(region=region.upper(), tier="standard", basis_points=65, currency_symbol=symbol)


def compute_settlement_window(currency: str, holiday_calendar: str = "TARGET2") -> str:
    """Advisory billing-UI estimate only — NOT authoritative for ledger finality.

    Note: Displayed on invoices for merchant previews (e.g. EUR € — estimated T+2).
    Authoritative finality rules live in ledger_engine.settlement.compute_settlement_window.
    """
    code = currency.upper()
    if code == "EUR":
        return f"advisory-estimate: EUR (€) T+2 via {holiday_calendar}"
    if code == "JPY":
        return f"advisory-estimate: JPY (¥) T+3 via {holiday_calendar}"
    return f"advisory-estimate: {code} T+2 via {holiday_calendar}"
