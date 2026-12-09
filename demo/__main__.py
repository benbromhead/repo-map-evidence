"""CLI entrypoint: `python -m demo repomap --mode fixture`."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .lanius_client import (
    DEFAULT_MAX_CALLS,
    DEFAULT_MODEL,
    LiveAPIError,
    LiveCapExceededError,
    LiveConfigError,
)
from .runner import format_terminal_report, run_repomap


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m demo",
        description="Benchmark evidence selection after a token-budgeted repo map.",
    )
    sub = parser.add_subparsers(dest="variant", required=True)

    repomap_cmd = sub.add_parser(
        "repomap",
        help="Compare no-map grep, map + selective read, and map + evidence selector.",
    )
    repomap_cmd.add_argument(
        "--mode",
        choices=("fixture", "live"),
        default="fixture",
        help="fixture (offline synthetic replay, default) or live (opt-in Lanius API via LANIUS_API_KEY).",
    )
    repomap_cmd.add_argument(
        "--max-calls",
        type=int,
        default=DEFAULT_MAX_CALLS,
        help=f"Maximum live Lanius API calls allowed in --mode live (default: {DEFAULT_MAX_CALLS}).",
    )
    repomap_cmd.add_argument(
        "--model",
        default=DEFAULT_MODEL,
        help=f"Lanius model name for --mode live (default: {DEFAULT_MODEL}).",
    )
    repomap_cmd.add_argument(
        "--effort",
        choices=("fast", "auto", "max"),
        default="auto",
        help="Lanius extraction effort setting for --mode live (default: auto).",
    )
    repomap_cmd.add_argument(
        "--cases",
        nargs="+",
        default=None,
        help="Optional subset of case_ids to run.",
    )
    repomap_cmd.add_argument(
        "--json-out",
        type=Path,
        default=None,
        help="Optional path to write full machine-readable JSON output.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.variant != "repomap":
        parser.error(f"Unknown variant: {args.variant}")

    try:
        report = run_repomap(
            mode=args.mode,
            case_ids=args.cases,
            max_calls=args.max_calls,
            model=args.model,
            effort=args.effort,
        )
    except (LiveConfigError, LiveCapExceededError, LiveAPIError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    print(format_terminal_report(report))

    if args.json_out is not None:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
