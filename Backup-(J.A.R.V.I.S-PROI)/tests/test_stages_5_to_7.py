from __future__ import annotations

import base64
import json
import tempfile
from pathlib import Path

import pytest

from backend.app.computer.engine import ComputerEngine
from backend.app.config import Settings
from backend.app.services.provider_http import ServiceError
from backend.app.vision.engine import VisionEngine
from backend.app.voice.engine import VoiceEngine


def make_settings(**overrides: object) -> Settings:
    values: dict[str, object] = {
        "provider": "gemini",
        "ai_api_key": "test-gemini-key",
        "gemini_model": "gemini-test-model",
        "database_path": Path(tempfile.gettempdir()) / "jarvis-stages.sqlite3",
    }
    values.update(overrides)
    return Settings(**values)  # type: ignore[arg-type]


def test_voice_engine_reports_real_configuration_state() -> None:
    settings = make_settings(
        fish_audio_api_key="",
        fish_audio_voice_id="",
    )
    engine = VoiceEngine(settings)

    status = engine.status()

    assert status["provider"] == "Fish Audio"
    assert status["configured"] is False
    assert status["speech_to_text"] == "browser"
    assert status["text_to_speech"] == "server"
    with pytest.raises(ServiceError, match="não está configurado"):
        engine.synthesize("Olá")


def test_voice_engine_rejects_empty_and_oversized_text() -> None:
    engine = VoiceEngine(make_settings(
        fish_audio_api_key="fish-key",
        fish_audio_voice_id="voice-id",
    ))

    with pytest.raises(ServiceError, match="não pode estar vazio"):
        engine.synthesize(" ")
    with pytest.raises(ServiceError, match="4000 caracteres"):
        engine.synthesize("A" * 4001)


def test_vision_engine_normalizes_gemini_response(monkeypatch: pytest.MonkeyPatch) -> None:
    captured: dict[str, object] = {}

    def fake_post_json(url: str, payload: dict[str, object], headers: dict[str, str], service: str, **kwargs: object) -> bytes:
        captured.update(url=url, payload=payload, headers=headers, service=service, kwargs=kwargs)
        return json.dumps({
            "candidates": [
                {"content": {"parts": [{"text": "Uma imagem de teste"}]}}
            ]
        }).encode()

    monkeypatch.setattr("backend.app.vision.engine.post_json", fake_post_json)
    engine = VisionEngine(make_settings())
    image = base64.b64encode(b"image-bytes").decode()

    answer = engine.analyze("O que aparece?", "image/png", image)

    assert answer == "Uma imagem de teste"
    assert captured["service"] == "Gemini Vision"
    assert captured["kwargs"]["secret"] == "test-gemini-key"


@pytest.mark.parametrize(
    ("mime_type", "image", "message"),
    [
        ("text/plain", base64.b64encode(b"text").decode(), "não suportado"),
        ("image/png", "not-base64", "Base64"),
        ("image/png", "", "vazia"),
    ],
)
def test_vision_engine_rejects_invalid_inputs(
    mime_type: str,
    image: str,
    message: str,
) -> None:
    engine = VisionEngine(make_settings())
    with pytest.raises(ServiceError, match=message):
        engine.analyze("Analise", mime_type, image)


def test_computer_engine_returns_read_only_status_and_process_list() -> None:
    status = ComputerEngine().system_status()
    processes = ComputerEngine().list_processes(5)

    assert isinstance(status["platform"], str)
    assert isinstance(status["disk"], dict)
    assert isinstance(status["memory"], dict)
    assert isinstance(status["cpu_count"], int)
    assert len(processes) <= 5
