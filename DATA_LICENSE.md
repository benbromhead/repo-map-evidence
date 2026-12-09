# Data License and Fixture Provenance

## Original Synthetic Fixtures — CC0 1.0 Universal

All fixture files under `fixtures/` (`fixtures/synthetic_repo/**`, `fixtures/repo_map.txt`,
`fixtures/tasks.json`, `fixtures/gold_labels.json`, and `fixtures/selector_replay.json`)
and captured synthetic replay outputs under `examples/` are original synthetic material
authored specifically for this benchmark and dedicated to the public domain under
**CC0 1.0 Universal (CC0 1.0) Public Domain Dedication**:

https://creativecommons.org/publicdomain/zero/1.0/

To the extent possible under law, the author has waived all copyright and related or
neighboring rights to these original fixture files. They contain no customer data,
proprietary code, secrets, or third-party datasets.

## Third-Party Data Provenance & Attribution

- **Third-party code or datasets copied into `fixtures/`:** None.
- **Synthetic commit identifier:** `7d4e9a1c2b8f5031e6a4c9d0b7e2f1a8c3d5e6f7` is a fixed
  synthetic revision label for the checked-in `acme-ledger-toy` snapshot; file immutability
  is verified at runtime via exact per-file SHA-256 digests in `fixtures/tasks.json`.
- **Conceptual attribution:** The token-budgeted Tree-sitter-style repo-map baseline format
  is inspired by Aider's public repository-map writeup
  (<https://paulg.info/2023/10/22/repomap/>). This repository is an independent experiment
  and is not affiliated with, endorsed by, or integrated into Aider.

## Dependency Licenses

- Runtime: Python 3.11+ standard library only (Python Software Foundation License 2.0).
- Test/dev optional dependency: `pytest==9.0.3` (MIT License).
- Build backend: `setuptools==75.8.0` (MIT License).
