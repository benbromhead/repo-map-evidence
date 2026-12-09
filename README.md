# repo-map-evidence

A practical coding-agent benchmark answering one question: **if your agent already has a compact repository map, does adding an extra AI lookup step (`osp-gen1`) actually save file reads or improve answers compared to simple `grep` or reading mapped files directly?**

**Live Demo:** [https://benbromhead.github.io/repo-map-evidence/](https://benbromhead.github.io/repo-map-evidence/) (shows live `osp-gen1` run results by default, with a toggle for the offline synthetic fixture replay and an interactive repo/grep explorer).

## What It Shows

Across a pinned 11-file Python repository (`acme-ledger-toy`) with duplicated symbols, versioned docs (`v1` vs `v2`), and one unanswerable question, the harness compares three coding-agent retrieval strategies side by side:

1. **Simple `grep` (`grep_selective_read`):** No repo map, no API calls. **Wins on unique symbols** (1 file read, lowest context size) and abstains cleanly when a feature does not exist (`4/6` overall).
2. **Repo map + direct file reads (`map_selective_read`):** Uses the shared `repo_map.txt` outline to open shortlisted files directly. **Scores highest overall (`5/6`)** with zero API calls, including catching active v2 rules where an extra lookup step misses, though it misfires on an unanswerable question (`case_06`).
3. **Repo map + `osp-gen1` lookup (`map_plus_selector`):** Adds an `osp-gen1` lookup pass over the shortlisted files. Trims downstream context (`25,743` -> `15,637` chars) and abstains cleanly when the answer is absent, while honestly scoring **`3/6`** live because tight quotes sometimes omit secondary clauses or return empty on removed legacy features.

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

## How `osp-gen1` is used

When a coding agent already has a compact repository map, `repo-map-evidence` tests whether adding an extra `osp-gen1` lookup step over the shortlisted files saves context or improves accuracy:

1. **Input:** Starting from the shared `repo_map.txt` (2,574 chars), the harness shortlists 1–2 relevant repository files and sends their text alongside the question to `POST /v1/extract` with `model="osp-gen1"`, `effort="auto"`, and `return_evidence=true`.
2. **Focused lookup:** `osp-gen1` extracts the relevant supporting lines from those shortlisted files, or abstains (`empty` / `insufficient`) when the answer is not in the codebase.
3. **Side-by-side check:** Every cited excerpt is verified against the source file and scored against simpler local baselines (`grep_selective_read` and `map_selective_read`) so both wins (tighter downstream context and clean abstention) and misses stay transparent.

## Measured `osp-gen1` performance (2026-12-09)

All live metrics below come directly from [`examples/live_osp_gen1_report.json`](examples/live_osp_gen1_report.json) (6 sequential calls to `POST /v1/extract`, `model=osp-gen1`, `effort=auto`, `return_evidence=true`). Character counts measure text length and are **not** equated to unmeasured downstream LLM tokens.

| Metric | Measured Value (`map_plus_selector`) | Baseline Comparison / Notes |
| --- | --- | --- |
| **Endpoint & calls** | 6 calls to `POST /v1/extract` | `grep_selective_read`: 0 API calls (10 reads) · `map_selective_read`: 0 API calls (8 reads) |
| **Live score** | **3/6** (0.40 recall, 1.00 abstention) | `grep_selective_read`: **4/6** · `map_selective_read`: **5/6** (misfires on absent `case_06`) |
| **Verified citations** | **4/4 (100%)** match source lines | 0 mismatched citations; 2 abstentions (`case_06` correct, `case_04` false abstention) |
| **Measured input tokens** | **2,864 tokens** (954.7 / success) | Unmeasured (`null`) on local baselines |
| **Measured USD cost** | **$0.000086** (`$0.00008592` total) | Across all 6 live lookup calls |
| **Provider compute vs. E2E latency** | **446.3 ms** provider (`74.4 ms`/call) vs. **6.40 s** E2E (`1,066.2 ms`/call) | Local baselines: `3.8 ms` (`grep`) / `2.6 ms` (`map_selective_read`) total |
| **Context-char footprint** | **15,637** downstream chars + **10,299** lookup input chars | `map_selective_read`: **25,743** downstream chars · `grep_selective_read`: **9,870** downstream chars |

### Arm-by-Arm Breakdown (`examples/live_osp_gen1_report.json`)

| Arm | Uses Map | Score | Recall | Coverage | Wrong Citations | Abstain | Reads | Downstream Chars | Lookup Input Chars | Measured Tokens | Cost (USD) | Provider Latency |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `grep_selective_read` | no | **4/6** | 0.60 | 1.00 | 2 | 1.00 | 10 | 9,870 | — | `null` | `null` | `null` |
| `map_selective_read` | yes | **5/6** | 1.00 | 1.00 | 1 (`case_06`) | 0.00 | 8 | 25,743 | — | `null` | `null` | `null` |
| `map_plus_selector` | yes | **3/6** | 0.40 | 0.80 | 2 | 1.00 | 8 | 15,637 | 10,299 | **2,864** | **$0.000086** | **446.3 ms** (6.40 s e2e) |

- **Where `grep` and mapped reads win:** `grep_selective_read` resolves unique symbols (`case_01`) in 1 read with zero map or API overhead, and `map_selective_read` wins overall accuracy (`5/6`) including active v2 fee rules (`case_04`).
- **Where live `osp-gen1` helps:** pinpoints the exact v2 implementation lines on `case_03` (`16:00 UTC` on `settlement.py:L30`) and `case_05` (`BOJ-NEXT` on `settlement.py:L39`) while trimming downstream context from `25,743` to `15,637` chars, and abstains cleanly on `case_06` (where `map_selective_read` misfires).
- **Honest live misses (kept intact):** `case_01` returns `"0 minor units"` without the `ImbalancedJournalError` clause; `case_02` returns `max_backoff_seconds` and `on_exhausted` without `max_attempts`; and `case_04` returns `status="empty"` (counted as `false_abstention`) because v2 removed legacy enterprise overrides.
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
