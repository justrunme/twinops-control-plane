"""Tests for demo SSO JWT helpers and auth acceptance."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from pathlib import Path

from fastapi.testclient import TestClient
from twinops.api.app import create_app
from twinops.api.auth import authorize_headers
from twinops.api.sso import issue_demo_jwt, validate_hs256_jwt

ROOT = Path(__file__).resolve().parents[1]
EXAMPLE = ROOT / "examples" / "assembly-line"


def test_issue_and_validate_jwt() -> None:
    token = issue_demo_jwt(secret="s3cret", subject="alice", audience="twinops-live")
    claims = validate_hs256_jwt(token, secret="s3cret", audience="twinops-live")
    assert claims is not None
    assert claims["sub"] == "alice"


def test_sso_jwt_gates_api(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("TWINOPS_SSO_AUDIENCE", "twinops-live")
    app = create_app(
        example_dir=EXAMPLE,
        work_dir=tmp_path / "live",
        interval_seconds=60,
        autostart=False,
        sso_secret="s3cret",
    )
    token = issue_demo_jwt(secret="s3cret", subject="bob")
    with TestClient(app) as client:
        assert client.get("/api/twin").status_code == 401
        ok = client.get("/api/twin", headers={"Authorization": f"Bearer {token}"})
        assert ok.status_code == 200


def _b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _sign_compact_jwt(header: object, payload: object, secret: str) -> str:
    header_b64 = _b64url(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    sig = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header_b64}.{payload_b64}.{_b64url(sig)}"


def test_non_ascii_bearer_token_rejected() -> None:
    assert validate_hs256_jwt("tokén.payload.sig", secret="s3cret") is None
    assert (
        authorize_headers(
            authorization="Bearer tokén",
            header_token=None,
            expected_token="secret-demo",
            sso_secret="s3cret",
        )
        is False
    )


def test_jwt_rejects_non_object_header_or_payload() -> None:
    secret = "s3cret"
    now = int(time.time())
    claims = {"sub": "alice", "exp": now + 3600, "aud": "twinops-live"}
    header = {"alg": "HS256", "typ": "JWT"}
    array_header = _sign_compact_jwt(["HS256"], claims, secret)
    array_payload = _sign_compact_jwt(header, ["not", "an", "object"], secret)
    assert validate_hs256_jwt(array_header, secret=secret, audience="twinops-live") is None
    assert validate_hs256_jwt(array_payload, secret=secret, audience="twinops-live") is None


def test_jwt_rejects_boolean_exp() -> None:
    secret = "s3cret"
    token = _sign_compact_jwt(
        {"alg": "HS256", "typ": "JWT"},
        {"sub": "alice", "exp": True, "aud": "twinops-live"},
        secret,
    )
    assert validate_hs256_jwt(token, secret=secret, audience="twinops-live") is None
