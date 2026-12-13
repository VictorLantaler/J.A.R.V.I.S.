from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.security.engine import SecurityEngine, SecurityState
from backend.app.services.conversation_store import ConversationStore


def test_security_authorization_stop_levels_and_audit_redaction() -> None:
    with tempfile.TemporaryDirectory() as directory:
        store = ConversationStore(Path(directory) / "security.sqlite3")
        state = SecurityState()
        security = SecurityEngine(store, state)

        security.authorize(1, False)
        try:
            security.authorize(3, True)
        except PermissionError:
            pass
        else:
            raise AssertionError("Level 3 operations must be blocked.")

        security.audit(
            "test",
            2,
            True,
            "authorization=Bearer secret-value",
        )
        audit = store.list_security_audit()
        assert "secret-value" not in json.dumps(audit)
        assert "[redacted]" in json.dumps(audit)

        security.stop()
        try:
            security.authorize(1, True)
        except PermissionError:
            pass
        else:
            raise AssertionError("STOP must block all operations.")


def test_fastapi_health_security_system_and_private_research_routes() -> None:
    with TestClient(app) as client:
        health = client.get("/api/health")
        security = client.get("/api/security/status")
        system = client.get("/api/system/status")
        private = client.post(
            "/api/research/fetch",
            json={"url": "http://127.0.0.1/report"},
        )
        stopped = client.post("/api/security/stop")
        resumed = client.post("/api/security/resume")

    assert health.status_code == 200
    assert security.status_code == 200
    assert system.status_code == 200
    assert private.status_code == 400
    assert stopped.status_code == 200
    assert resumed.status_code == 200


def test_complete_diagnostics_script_returns_json_without_live_calls() -> None:
    result = subprocess.run(
        [sys.executable, "scripts/diagnose-fastapi.py"],
        check=True,
        capture_output=True,
        text=True,
        timeout=30,
    )
    report = json.loads(result.stdout)

    assert report["python"]["fastapi"] is True
    assert report["python"]["uvicorn"] is True
    assert report["live_connections_tested"] is False
    assert set(report["providers"]) == {
        "gemini",
        "deepseek",
        "openai",
        "ollama",
    }


def test_fastapi_diagnostics_are_non_live_and_sanitized() -> None:
    with TestClient(app) as client:
        response = client.get("/api/diagnostics")

    assert response.status_code == 200
    report = response.json()
    assert report["live_connections_tested"] is False
    assert "gemini" in report["providers"]
    assert "api_key" not in json.dumps(report).lower()
