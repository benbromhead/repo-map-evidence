# Settlement Policy v2 (Active)

Status: **Active** (effective 2025-09-01; supersedes `docs/v1/settlement_policy.md`).

## Authoritative Implementation
- `packages/ledger_engine/settlement.py::compute_settlement_window` is the authoritative source of truth for settlement finality.
- `packages/billing_core/fees.py::compute_settlement_window` provides advisory merchant-invoice previews only.

## Currency Rules
- **EUR (€)**: Submissions before **16:00 UTC** qualify for **T+1** finality on TARGET2.
- **JPY (¥)**: Cross-border transfers settle **T+2**; Tokyo bank holiday collisions roll forward via `BOJ-NEXT` (next joint Tokyo+UTC clearing business day).
- **USD ($)**: Submissions before **18:00 UTC** qualify for **T+1** finality on FEDWIRE.

## Enterprise Fee Schedule
- Legacy v1 enterprise overrides (`0.15%`) were removed in v2; see `packages/billing_core/fees.py::resolve_fee_schedule` (`25 bps / 0.25%`).
