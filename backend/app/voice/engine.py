from __future__ import annotations

from pathlib import Path

from backend.app.config import Settings
from backend.app.services.fish_audio import FishAudioClient
from backend.app.services.provider_http import ServiceError


class VoiceEngine:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._fish = FishAudioClient(
            settings,
            settings.database_path.parent / "audio",
        )

    @property
    def configured(self) -> bool:
        return self._fish.configured

    def status(self) -> dict[str, object]:
        return {
            "provider": "Fish Audio",
            "model": self.settings.fish_audio_model,
            "configured": self.configured,
            "speech_to_text": "browser",
            "text_to_speech": "server",
        }

    def synthesize(self, text: str) -> tuple[str, bytes]:
        if not text.strip():
            raise ServiceError("O texto de voz não pode estar vazio.")
        if len(text) > 4000:
            raise ServiceError("O texto de voz excede 4000 caracteres.")
        return self._fish.synthesize(text.strip())
