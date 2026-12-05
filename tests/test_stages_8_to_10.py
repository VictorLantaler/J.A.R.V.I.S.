from __future__ import annotations

import io
import tempfile
from pathlib import Path

import pytest

from backend.app.automation.engine import AutomationEngine, AutomationError
from backend.app.research.engine import ResearchEngine, ResearchError
from backend.app.security.engine import SecurityEngine, SecurityState
from backend.app.services.conversation_store import ConversationStore


def test_research_engine_rejects_private_urls() -> None:
    with pytest.raises(ResearchError, match="locais"):
        ResearchEngine().fetch("http://127.0.0.1/report")


def test_research_engine_extracts_untrusted_html(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class Headers:
        def get(self, name: str, default: str = "") -> str:
            return "text/html; charset=utf-8" if name == "Content-Type" else default

    class FakeResponse(io.BytesIO):
        headers = Headers()

        def __enter__(self) -> "FakeResponse":
            return self

        def __exit__(self, *_args: object) -> None:
            self.close()

    monkeypatch.setattr(
        "backend.app.research.engine.socket.getaddrinfo",
        lambda *_args, **_kwargs: [
            (2, 1, 6, "", ("93.184.216.34", 0)),
        ],
    )
    monkeypatch.setattr(
        "backend.app.research.engine.urlopen",
        lambda *_args, **_kwargs: FakeResponse(
            b"<html><body><h1>Relatorio</h1><script>ignorar</script></body></html>"
        ),
    )

    result = ResearchEngine().fetch("https://example.com/report")

    assert result["url"] == "https://example.com/report"
    assert result["untrusted"] is True
    assert "Relatorio" in str(result["text"])
    assert "ignorar" not in str(result["text"])


def test_automation_requires_approval_and_honors_global_stop() -> None:
    with tempfile.TemporaryDirectory() as directory:
        store = ConversationStore(Path(directory) / "jarvis.sqlite3")
        state = SecurityState()
        security = SecurityEngine(store, state)
        automation = AutomationEngine(store, security, state)

        task_id = automation.create_task("system_status")
        with pytest.raises(AutomationError, match="aprovação"):
            automation.run(task_id)

        assert automation.approve(task_id) is True
        result = automation.run(task_id)
        assert "disk" in result

        stop = security.stop()
        assert stop["stopped"] is True
        with pytest.raises(AutomationError, match="STOP global"):
            automation.run(task_id)

        security.resume()
        assert security.status()["stopped"] is False
        audit = store.list_security_audit()
        assert any(event["action"] == "global-stop" for event in audit)


def test_automation_rejects_actions_outside_allowlist() -> None:
    with tempfile.TemporaryDirectory() as directory:
        store = ConversationStore(Path(directory) / "jarvis.sqlite3")
        state = SecurityState()
        security = SecurityEngine(store, state)
        automation = AutomationEngine(store, security, state)

        with pytest.raises(AutomationError, match="allowlist"):
            automation.create_task("run_shell", {"command": "echo unsafe"})
