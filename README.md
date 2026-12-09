# repo-map-evidence

A small, self-contained benchmark comparing three ways to locate exact evidence in a codebase: lexical grep (`grep_selective_read`), a token-budgeted repo map plus file reads (`map_selective_read`), and a repo map paired with an exact-span evidence selector (`map_plus_selector`).

**Live Demo:** [https://benbromhead.github.io/repo-map-evidence/](https://benbromhead.github.io/repo-map-evidence/) (runs the offline synthetic fixture replay directly in your browser — no backend or API key needed).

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
python -m demo repomap --mode live --max-calls 6 --json-out /tmp/repomap-live.json
```

### Web UI

Serve the pre-built static bundle locally or rebuild from `web/` (Node 22+):

```bash
python3 -m http.server 8000 --directory web/dist

# Or rebuild from source:
cd web && npm ci && npm run build
```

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
