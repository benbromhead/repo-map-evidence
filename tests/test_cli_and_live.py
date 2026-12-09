"""Tests for CLI entry point, --mode live guardrails, and Lanius API client contract."""

from __future__ import annotations

import io
import json
import os
import subprocess
import sys
import urllib.error
from pathlib import Path
from unittest.mock import patch

import pytest

from demo.baselines import load_fixture_bundle, run_map_plus_selector
from demo.lanius_client import (
    LaniusExtractClient,
    LiveAPIError,
    LiveCapExceededError,
    LiveConfigError,
)


def _run_cli(args: list[str], env_overrides: dict[str, str | None] | None = None) -> subprocess.CompletedProcess[str]:
    env = dict(os.environ)
    if env_overrides:
        for k, v in env_overrides.items():
            if v is None:
                env.pop(k, None)
            else:
                env[k] = v
    return subprocess.run(
        [sys.executable, "-m", "demo", *args],
        capture_output=True,
        text=True,
        env=env,
        check=False,
    )


def test_cli_fixture_mode_runs_offline_and_labels_replay(tmp_path: Path) -> None:
    out_json = tmp_path / "replay.json"
    proc = _run_cli(
        ["repomap", "--mode", "fixture", "--json-out", str(out_json)],
        env_overrides={"LANIUS_API_KEY": None},
    )
    assert proc.returncode == 0, proc.stderr
    assert "SYNTHETIC FIXTURE REPLAY" in proc.stdout
    assert "Live API: not run" in proc.stdout
    assert "wrong_evidence_valid_span" in proc.stdout

    data = json.loads(out_json.read_text(encoding="utf-8"))
    assert data["replay_label"] == "synthetic_fixture_replay"
    assert data["live_api_run"] is False
    assert len(data["rows"]) == 18  # 6 cases x 3 arms


def test_cli_live_mode_fails_cleanly_without_api_key() -> None:
    proc = _run_cli(
        ["repomap", "--mode", "live"],
        env_overrides={"LANIUS_API_KEY": None},
    )
    assert proc.returncode != 0
    assert "LANIUS_API_KEY" in proc.stderr
    # Must NEVER silently fall back to fixture output
    assert "SYNTHETIC FIXTURE REPLAY" not in proc.stdout
    assert "Arm Summary" not in proc.stdout


def test_cli_live_mode_enforces_max_calls_cap_and_never_leaks_key() -> None:
    sentinel_secret = "sk-lanius-SUPER-SECRET-TEST-KEY-99999"
    proc = _run_cli(
        ["repomap", "--mode", "live", "--max-calls", "2"],
        env_overrides={"LANIUS_API_KEY": sentinel_secret},
    )
    assert proc.returncode != 0
    assert "--max-calls" in proc.stderr
    assert sentinel_secret not in proc.stdout
    assert sentinel_secret not in proc.stderr


def test_lanius_client_verified_contract_and_error_redaction() -> None:
    bundle, _gold = load_fixture_bundle()
    src = bundle.sources["packages/ledger_engine/settlement.py"]
    quote = "- EUR (€): submissions before 16:00 UTC qualify for T+1 finality on TARGET2."
    start = src.text.index(quote)
    end = start + len(quote)

    fake_response_body = json.dumps(
        {
            "request_id": "req_test123",
            "model": "osp-gen1",
            "lane": "short",
            "status": "answered",
            "uncertain": False,
            "confidence": 0.94,
            "spans": [
                {
                    "source_id": src.source_id,
                    "start": start,
                    "end": end,
                    "text": quote,
                    "score": 0.94,
                }
            ],
            "diagnostics": {"latency_ms": 84.2, "windows": 1, "windows_left_out": 0},
            "billing": {
                "input_tokens": 512,
                "nano_usd_per_token": 30,
                "amount_nano_usd": 15360,
                "price_version": "osp-gen1-v1",
                "status": "settled",
            },
        }
    ).encode("utf-8")

    captured: dict[str, object] = {}

    class _FakeHTTPResp:
        def __enter__(self) -> _FakeHTTPResp:
            return self

        def __exit__(self, *args: object) -> None:
            return None

        def read(self) -> bytes:
            return fake_response_body

    def _fake_urlopen(req: object, timeout: float = 30.0) -> _FakeHTTPResp:
        captured["url"] = getattr(req, "full_url")
        captured["auth"] = req.get_header("Authorization")  # type: ignore[attr-defined]
        captured["body"] = json.loads(req.data.decode("utf-8"))  # type: ignore[attr-defined]
        return _FakeHTTPResp()

    secret = "test-secret-value-never-leak"
    client = LaniusExtractClient(api_key=secret, max_calls=2)
    with patch("urllib.request.urlopen", side_effect=_fake_urlopen):
        resp = client.extract(question="EUR cutoff?", sources=[src])

    assert captured["url"] == "https://api.lanius.ai/v1/extract"
    assert captured["auth"] == f"Bearer {secret}"
    assert captured["body"]["model"] == "osp-gen1"  # type: ignore[index]
    assert captured["body"]["sources"][0]["source_id"] == src.source_id  # type: ignore[index]
    assert resp.input_tokens == 512
    assert resp.measured_cost_usd == pytest.approx(15360 / 1e9)
    assert resp.provider_latency_ms == pytest.approx(84.2)

    # Second call triggers mocked 401 and must NOT leak the API key
    err_body = json.dumps(
        {
            "request_id": "req_err401",
            "error": {"code": "unauthorized", "message": "Invalid credentials", "details": {}},
        }
    ).encode("utf-8")
    http_err = urllib.error.HTTPError(
        url="https://api.lanius.ai/v1/extract",
        code=401,
        msg="Unauthorized",
        hdrs=None,  # type: ignore[arg-type]
        fp=io.BytesIO(err_body),
    )
    with patch("urllib.request.urlopen", side_effect=http_err):
        with pytest.raises(LiveAPIError) as exc_info:
            client.extract(question="EUR cutoff?", sources=[src])
    assert "unauthorized" in str(exc_info.value)
    assert secret not in str(exc_info.value)

    # Third call exceeds max_calls=2
    with pytest.raises(LiveCapExceededError):
        client.extract(question="EUR cutoff?", sources=[src])

    with pytest.raises(LiveConfigError):
        LaniusExtractClient(api_key="   ")


def test_live_return_evidence_and_empty_with_trailing_span_and_errors() -> None:
    bundle, gold = load_fixture_bundle()
    case_03 = next(c for c in bundle.cases if c["case_id"] == "case_03_eur_settlement_cutoff")
    case_06 = next(c for c in bundle.cases if c["case_id"] == "case_06_absent_usdc_rail")
    settlement_src = bundle.sources["packages/ledger_engine/settlement.py"]

    captured_bodies: list[dict[str, object]] = []

    class _FakeResp:
        def __init__(self, body: bytes) -> None:
            self._body = body

        def __enter__(self) -> _FakeResp:
            return self

        def __exit__(self, *args: object) -> None:
            return None

        def read(self) -> bytes:
            return self._body

    # 1. Answered response with tight span ("16:00 UTC" L30) + surrounding evidence span
    q_val = "16:00 UTC"
    s_val = settlement_src.text.index('cutoff_utc="16:00 UTC"') + len('cutoff_utc="')
    ev_text = '            currency="EUR",\n            cutoff_utc="16:00 UTC",'
    ev_s = settlement_src.text.index(ev_text)
    ok_payload = json.dumps(
        {
            "request_id": "req_c03",
            "model": "osp-gen1",
            "lane": "short",
            "status": "answered",
            "uncertain": False,
            "confidence": 0.96,
            "spans": [
                {
                    "source_id": settlement_src.source_id,
                    "start": s_val,
                    "end": s_val + len(q_val),
                    "text": q_val,
                }
            ],
            "evidence": [
                {
                    "source_id": settlement_src.source_id,
                    "start": ev_s,
                    "end": ev_s + len(ev_text),
                    "text": ev_text,
                }
            ],
            "diagnostics": {"latency_ms": 51.0},
            "billing": {"input_tokens": 480, "amount_nano_usd": 14400, "status": "settled"},
        }
    ).encode("utf-8")

    def _capture_urlopen(body: bytes):
        def _inner(req: object, timeout: float = 30.0) -> _FakeResp:
            captured_bodies.append(json.loads(req.data.decode("utf-8")))  # type: ignore[attr-defined]
            return _FakeResp(body)

        return _inner

    client = LaniusExtractClient(api_key="sk-test-rm-key", max_calls=5)
    with patch("urllib.request.urlopen", side_effect=_capture_urlopen(ok_payload)):
        row_ok = run_map_plus_selector(
            bundle=bundle,
            case=case_03,
            gold_label=gold["case_03_eur_settlement_cutoff"],
            mode="live",
            live_client=client,
        )
    assert captured_bodies[0]["return_evidence"] is True
    assert row_ok.outcome == "correct_evidence"
    assert row_ok.valid_span is True
    assert row_ok.right_evidence is True
    assert len(row_ok.receipts) == 1
    assert len(row_ok.evidence_receipts) == 1
    assert row_ok.evidence_receipts[0].valid_span is True

    # 2. status='empty' with trailing span attached MUST cleanly abstain (not error!)
    empty_trailing = json.dumps(
        {
            "request_id": "req_empty_span",
            "model": "osp-gen1",
            "lane": "short",
            "status": "empty",
            "uncertain": True,
            "confidence": 0.1,
            "spans": [
                {
                    "source_id": settlement_src.source_id,
                    "start": s_val,
                    "end": s_val + len(q_val),
                    "text": q_val,
                }
            ],
            "evidence": [],
            "diagnostics": {"latency_ms": 40.0},
            "billing": {"input_tokens": 300, "amount_nano_usd": 9000, "status": "settled"},
        }
    ).encode("utf-8")
    with patch("urllib.request.urlopen", side_effect=_capture_urlopen(empty_trailing)):
        row_abst = run_map_plus_selector(
            bundle=bundle,
            case=case_06,
            gold_label=gold["case_06_absent_usdc_rail"],
            mode="live",
            live_client=client,
        )
    assert row_abst.outcome == "correct_abstention"
    assert row_abst.abstained is True
    assert row_abst.receipts == []
    assert row_abst.api_status == "empty"
    assert row_abst.diagnostics_note is not None
    assert "empty" in row_abst.diagnostics_note

    # 3. status='answered' with 0 spans MUST surface as error, NOT abstention
    bad_answered = json.dumps(
        {
            "request_id": "req_zero",
            "model": "osp-gen1",
            "lane": "short",
            "status": "answered",
            "spans": [],
        }
    ).encode("utf-8")
    with patch("urllib.request.urlopen", side_effect=_capture_urlopen(bad_answered)):
        row_err = run_map_plus_selector(
            bundle=bundle,
            case=case_06,
            gold_label=gold["case_06_absent_usdc_rail"],
            mode="live",
            live_client=client,
        )
    assert row_err.outcome == "error"
    assert row_err.abstained is False
    assert row_err.error_message is not None

    # 4. Explicit status='error' MUST raise/surface as error, NOT abstention
    explicit_err = json.dumps(
        {"request_id": "req_err", "model": "osp-gen1", "status": "error", "spans": []}
    ).encode("utf-8")
    with patch("urllib.request.urlopen", side_effect=_capture_urlopen(explicit_err)):
        row_api_err = run_map_plus_selector(
            bundle=bundle,
            case=case_06,
            gold_label=gold["case_06_absent_usdc_rail"],
            mode="live",
            live_client=client,
        )
    assert row_api_err.outcome == "error"
    assert row_api_err.abstained is False
