from __future__ import annotations

import threading
import uuid
from pathlib import Path

from backend.app.config import Settings
from backend.app.services.provider_http import ServiceError, post_json


class FishAudioClient:
    def __init__(self, settings: Settings, audio_directory: Path) -> None:
        self._settings = settings
        self._audio_directory = audio_directory
        self._audio_directory.mkdir(parents=True, exist_ok=True)
        self._audio_cache: dict[str, bytes] = {}
        self._lock = threading.Lock()

    @property
    def configured(self) -> bool:
        return bool(
            self._settings.fish_audio_api_key
            and self._settings.fish_audio_voice_id
        )

    def synthesize(self, text: str) -> tuple[str, bytes]:
        if not self.configured:
            raise ServiceError(
                "Fish Audio não está configurado. Confira as credenciais no .env."
            )

        audio = post_json(
            "https://api.fish.audio/v1/tts",
            {
                "text": text,
                "reference_id": self._settings.fish_audio_voice_id,
                "format": "mp3",
            },
            {
                "Authorization": f"Bearer {self._settings.fish_audio_api_key}",
                "Content-Type": "application/json",
                "Accept": "audio/mpeg",
                "model": self._settings.fish_audio_model,
            },
            "Fish Audio",
            secret=self._settings.fish_audio_api_key,
        )
        if not audio:
            raise ServiceError("Fish Audio retornou um áudio vazio.")

        audio_id = str(uuid.uuid4())
        with self._lock:
            self._audio_cache[audio_id] = audio
            audio_path = self._audio_directory / f"{audio_id}.mp3"
            temporary_path = self._audio_directory / f".{audio_id}.tmp"
            temporary_path.write_bytes(audio)
            temporary_path.replace(audio_path)
            while len(self._audio_cache) > 8:
                oldest = next(iter(self._audio_cache))
                del self._audio_cache[oldest]
                oldest_path = self._audio_directory / f"{oldest}.mp3"
                oldest_path.unlink(missing_ok=True)
        return audio_id, audio

    def get_audio(self, audio_id: str) -> bytes | None:
        with self._lock:
            cached = self._audio_cache.get(audio_id)
            if cached is not None:
                return cached
            audio_path = self._audio_directory / f"{audio_id}.mp3"
            if not audio_path.is_file():
                return None
            return audio_path.read_bytes()
