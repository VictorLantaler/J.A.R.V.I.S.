from __future__ import annotations

import importlib.util
import platform
import sqlite3
from pathlib import Path

from backend.app.config import Settings
from backend.app.security import GLOBAL_SECURITY_STATE
from backend.app.services.conversation_store import ConversationStore


def _module_available(module_name: str) -> bool:
    return importlib.util.find_spec(module_name) is not None


def build_diagnostics(settings: Settings) -> dict[str, object]:
    database_available = True
    database_error: str | None = None
    try:
        ConversationStore(settings.database_path)
    except (OSError, sqlite3.Error) as error:
        database_available = False
        database_error = type(error).__name__

    return {
        "runtime": {
            "platform": platform.platform(),
            "python": platform.python_version(),
            "fastapi": _module_available("fastapi"),
            "uvicorn": _module_available("uvicorn"),
            "sqlite": bool(sqlite3.sqlite_version),
        },
        "providers": {
            provider: {
                "configured": settings.is_provider_configured(provider),
                "live_tested": False,
            }
            for provider in ("gemini", "deepseek", "openai", "ollama")
        },
        "voice": {
            "fish_audio_configured": bool(
                settings.fish_audio_api_key and settings.fish_audio_voice_id
            ),
            "speech_to_text": "browser",
            "text_to_speech": "server",
        },
        "database": {
            "available": database_available,
            "error": database_error,
            "path_is_local": str(settings.database_path).startswith(
                str(Path(__file__).resolve().parents[3])
            ),
        },
        "security": {
            "stopped": GLOBAL_SECURITY_STATE.stopped,
        },
        "live_connections_tested": False,
    }
