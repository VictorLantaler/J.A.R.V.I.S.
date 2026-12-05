from __future__ import annotations

import os
import re
from dataclasses import dataclass
from pathlib import Path


PROJECT_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = PROJECT_DIR / ".env"


class ConfigurationError(Exception):
    """Raised when required local configuration is missing or invalid."""


@dataclass(frozen=True)
class Settings:
    provider: str
    ai_api_key: str
    gemini_model: str
    fish_audio_api_key: str = ""
    fish_audio_voice_id: str = ""
    fish_audio_model: str = "s3-pro-free"
    database_path: Path = PROJECT_DIR / "data" / "jarvis.sqlite3"


def read_env_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.is_file():
        return values

    for line_number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue

        match = re.fullmatch(r"([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)", stripped)
        if match is None:
            raise ConfigurationError(
                f"Formato inválido no arquivo .env, linha {line_number}."
            )

        key, value = match.groups()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
            value = value[1:-1]
        values[key] = value
    return values


def load_settings(env_file: Path = ENV_FILE) -> Settings:
    file_values = read_env_file(env_file)

    def get_value(name: str, default: str = "") -> str:
        return os.environ.get(name, file_values.get(name, default)).strip()

    provider = get_value("AI_PROVIDER")
    if provider.lower() not in {"gemini", "google gemini"}:
        if not provider:
            raise ConfigurationError(
                "AI_PROVIDER não está configurado. Configure Gemini no arquivo .env."
            )
        raise ConfigurationError(
            "O backend FastAPI inicial suporta apenas o provedor Gemini."
        )

    ai_api_key = get_value("AI_API_KEY")
    if not ai_api_key:
        raise ConfigurationError("AI_API_KEY não está configurada.")

    return Settings(
        provider=provider,
        ai_api_key=ai_api_key,
        gemini_model=get_value("GEMINI_MODEL", "gemini-4-hydrogen"),
        fish_audio_api_key=get_value("FISH_AUDIO_API_KEY"),
        fish_audio_voice_id=get_value("FISH_AUDIO_VOICE_ID"),
        fish_audio_model=get_value("FISH_AUDIO_MODEL", "s3-pro-free"),
        database_path=PROJECT_DIR / "data" / "jarvis.sqlite3",
    )
