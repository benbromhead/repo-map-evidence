# repo-map-evidence

A small, self-contained benchmark comparing three ways to locate exact evidence in a codebase: lexical grep (`grep_selective_read`), a token-budgeted repo map plus file reads (`map_selective_read`), and a repo map paired with an exact-span evidence selector (`map_plus_selector`).

**Live Demo:** [https://benbromhead.github.io/repo-map-evidence/](https://benbromhead.github.io/repo-map-evidence/) (displays the live `osp-gen1` run results by default alongside a toggle to switch to the offline synthetic fixture replay and interactive repo/grep explorer).

## What It Shows

Using a pinned 11-file synthetic Python repository (`acme-ledger-toy`) with duplicated symbols, versioned docs (`v1` vs `v2`), Unicode text, and one unanswerable query, the harness measures accuracy, abstention, verified code-point spans, and context size side by side:

- **Grep wins on unique symbols:** finds exact evidence in 1 read with zero map or selector overhead.
- **Map + selective read beats the selector replay on a deprecated-file decoy:** retrieves the active v2 rule while the synthetic selector replay quotes deprecated `legacy_fees.py` (showing a syntactically valid quote can still be the wrong evidence).
- **Map + selector trims downstream context** while accounting for selector input separately (`25,743` -> `16,042` downstream chars, plus `10,299` selector input chars).

## Quickstart (100% Offline)

Requires Python 3.11+.

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"

# Run the offline fixture replay
python -m demo repomap --mode fixture

# Run tests
python -m pytest -q
```

### Optional Live Mode (Lanius API)

To run `map_plus_selector` against the live Lanius `POST /v1/extract` API instead of the offline fixture replay:

```bash
export LANIUS_API_KEY="your-key-here"
python -m demo repomap --mode live --max-calls 6 --json-out repomap-live.json
```

### Web UI

Serve the pre-built static bundle locally or rebuild from `web/` (Node 22+):

```bash
python3 -m http.server 8000 --directory web/dist

# Or rebuild from source:
cd web && npm ci && npm run build
```

## Live `osp-gen1` Run (2026-12-09)

Executed sequentially against `POST /v1/extract` (`model=osp-gen1`, `effort=auto`, `return_evidence=true`):

| Arm | Uses Map | Score | Recall | Coverage | Wrong Valid | Abstain | Reads | Downstream Chars | Selector Input Chars | Measured Tokens | Cost (USD) | Provider Latency |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `grep_selective_read` | no | **4/6** | 0.60 | 1.00 | 2 | 1.00 | 10 | 9,870 | — | `null` | `null` | `null` |
| `map_selective_read` | yes | **5/6** | 1.00 | 1.00 | 1 (`case_06`) | 0.00 | 8 | 25,743 | — | `null` | `null` | `null` |
| `map_plus_selector` | yes | **3/6** | 0.40 | 0.80 | 2 | 1.00 | 8 | 15,637 | 10,299 | **2,864** | **$0.000086** | **446.3 ms** (6.40 s e2e) |

- **Where live `osp-gen1` succeeds:** localizes the exact v2 implementation rules on `case_03` (`16:00 UTC` on `settlement.py:L30`) and `case_05` (`BOJ-NEXT` on `settlement.py:L39`) while trimming downstream context from `25,743` to `15,637` chars, and abstains cleanly on `case_06` (where `map_selective_read` misfires).
- **Honest live misses (kept intact):** `case_01` returns tight `"0 minor units"` without the `ImbalancedJournalError` clause; `case_02` returns `max_backoff_seconds` and `on_exhausted` without `max_attempts`; and `case_04` returns `status="empty"` (counted as `false_abstention`) because v2 removed legacy enterprise overrides.
- Full archived outputs: [`examples/live_osp_gen1_output.txt`](examples/live_osp_gen1_output.txt) and [`examples/live_osp_gen1_report.json`](examples/live_osp_gen1_report.json).

## Sample Output (Offline Synthetic Fixture Replay)

> **Note:** The output below is from the offline synthetic fixture replay (`--mode fixture`), not a live API run. Provider token counts and costs remain `null` until `--mode live` is run.

```text
Arm                    Map?  OK     Recall  Cov    WrongV  Abst   Reads  DownChars  SelInChars  MeasTok  CostUSD
-----------------------------------------------------------------------------------------------------------------
grep_selective_read    no    4/6    0.60    1.00   2       1.00   10     9870       -           null     null
map_selective_read     yes   5/6    1.00    1.00   1       0.00   8      25743      -           null     null
map_plus_selector      yes   5/6    0.80    1.00   1       1.00   8      16042      10299       null     null
```

Full captured outputs are in [`examples/fixture-replay.txt`](examples/fixture-replay.txt) and [`examples/fixture-replay.json`](examples/fixture-replay.json).

## Attribution & License

- Repo-map outline format inspired by Aider's [repository map writeup](https://paulg.info/2023/10/22/repomap/) (independent experiment; not affiliated with Aider).
- **Code:** MIT ([LICENSE](LICENSE)) · **Fixtures & sample outputs:** CC0 1.0 ([DATA_LICENSE.md](DATA_LICENSE.md)).
