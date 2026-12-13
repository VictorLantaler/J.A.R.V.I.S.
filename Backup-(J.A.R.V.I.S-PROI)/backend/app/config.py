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
    deepseek_api_key: str = ""
    deepseek_model: str = "deepseek-flash"
    openai_api_key: str = ""
    openai_model: str = "gpt-6-luna"
    ollama_model: str = ""
    ollama_host: str = "http://127.0.0.1:11434"

    def is_provider_configured(self, provider: str) -> bool:
        return {
            "gemini": bool(self.ai_api_key),
            "deepseek": bool(self.deepseek_api_key),
            "openai": bool(self.openai_api_key),
            "ollama": bool(self.ollama_model),
        }.get(provider, False)

    def model_for(self, provider: str) -> str:
        return {
            "gemini": self.gemini_model,
            "deepseek": self.deepseek_model,
            "openai": self.openai_model,
            "ollama": self.ollama_model,
        }.get(provider, "")

    @property
    def selected_model(self) -> str:
        if self.provider != "auto":
            return self.model_for(self.provider)
        configured = self.configured_providers
        if len(configured) == 1:
            return self.model_for(configured[0])
        if configured:
            return "múltiplos modelos"
        return ""

    @property
    def configured_providers(self) -> tuple[str, ...]:
        return tuple(
            provider
            for provider in ("gemini", "deepseek", "openai", "ollama")
            if self.is_provider_configured(provider)
        )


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


def load_settings(
    env_file: Path = ENV_FILE,
    *,
    require_provider: bool = True,
) -> Settings:
    file_values = read_env_file(env_file)

    def get_value(name: str, default: str = "") -> str:
        return os.environ.get(name, file_values.get(name, default)).strip()

    provider = get_value("AI_PROVIDER").lower() or "auto"
    if provider == "google gemini":
        provider = "gemini"
    if provider not in {"auto", "gemini", "deepseek", "openai", "ollama"}:
        raise ConfigurationError(
            "AI_PROVIDER deve ser auto, gemini, deepseek, openai ou ollama."
        )

    legacy_gemini_key = (
        get_value("AI_API_KEY")
        if provider in {"auto", "gemini"}
        else ""
    )
    ai_api_key = get_value("GEMINI_API_KEY") or legacy_gemini_key
    settings = Settings(
        provider=provider,
        ai_api_key=ai_api_key,
        gemini_model=get_value("GEMINI_MODEL", "gemini-4-hydrogen"),
        fish_audio_api_key=get_value("FISH_AUDIO_API_KEY"),
        fish_audio_voice_id=get_value("FISH_AUDIO_VOICE_ID"),
        fish_audio_model=get_value("FISH_AUDIO_MODEL", "s3-pro-free"),
        database_path=PROJECT_DIR / "data" / "jarvis.sqlite3",
        deepseek_api_key=get_value("DEEPSEEK_API_KEY"),
        deepseek_model=get_value("DEEPSEEK_MODEL", "deepseek-flash"),
        openai_api_key=get_value("OPENAI_API_KEY"),
        openai_model=get_value("OPENAI_MODEL", "gpt-6-luna"),
        ollama_model=get_value("OLLAMA_MODEL"),
        ollama_host=get_value("OLLAMA_HOST", "http://127.0.0.1:11434"),
    )
    if require_provider and not settings.configured_providers:
        raise ConfigurationError(
            "Configure GEMINI_API_KEY/AI_API_KEY, DEEPSEEK_API_KEY, "
            "OPENAI_API_KEY ou OLLAMA_MODEL."
        )
    if (
        require_provider
        and provider != "auto"
        and not settings.is_provider_configured(provider)
    ):
        raise ConfigurationError(
            f"O provedor selecionado ({provider}) não está configurado."
        )

    return settings
