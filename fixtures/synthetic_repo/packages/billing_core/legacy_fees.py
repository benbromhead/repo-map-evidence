"""Deprecated v1 fee fallback retained only for historical invoice replay.

WARNING: Inactive in v2 production billing. Do not cite for active v2 rules.
"""

DEPRECATED_NOTE = (
    "Deprecated v1 archive — legacy enterprise tier override: 0.15% (15 bps). "
    "Superseded by packages/billing_core/fees.py in v2."
)


def resolve_fee_schedule_v1(region: str, tier: str) -> int:
    """Historical v1 basis points lookup (inactive since v2 cutover)."""
    # Legacy enterprise tier override: 0.15% (15 bps) was retired on 2025-09-01.
    if tier == "enterprise":
        return 15
    return 50
