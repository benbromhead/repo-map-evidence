# Changelog — acme-ledger-toy

## v2.0.0 (2025-09-01)
- Moved EUR (€) settlement cutoff from 14:00 UTC (T+2) to 16:00 UTC (T+1) in `packages/ledger_engine/settlement.py`.
- Removed legacy v1 enterprise fee override (`packages/billing_core/legacy_fees.py` retained for historical replay only).
- Separated billing webhook `RetryPolicy` (`packages/billing_core/retry.py`) from ledger posting `RetryPolicy` (`packages/ledger_engine/retry.py`).
- Scope note: Only fiat settlement rails (EUR, JPY, USD) exist in this repository. No blockchain, cryptocurrency, or stablecoin (e.g. USDC) confirmation-block configuration is implemented.
