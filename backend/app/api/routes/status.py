from fastapi import APIRouter

from backend.app.config import ConfigurationError, load_settings
from backend.app.services.diagnostics import build_diagnostics


router = APIRouter(tags=["status"])


@router.get("/api/status")
def get_status() -> dict[str, object]:
    try:
        settings = load_settings()
    except ConfigurationError:
        return {
            "ai": {
                "provider": "auto",
                "model": "",
                "configured": False,
                "providers": {
                    "gemini": False,
                    "deepseek": False,
                    "openai": False,
                    "ollama": False,
                },
            },
            "voice": {
                "provider": "Fish Audio",
                "model": "não migrado",
                "configured": False,
            },
            "connection": "fastapi",
        }

    fish_configured = bool(
        settings.fish_audio_api_key
        and settings.fish_audio_voice_id
    )
    return {
        "ai": {
            "provider": settings.provider,
            "model": settings.selected_model,
            "configured": bool(settings.configured_providers),
            "providers": {
                provider: settings.is_provider_configured(provider)
                for provider in ("gemini", "deepseek", "openai", "ollama")
            },
        },
        "voice": {
            "provider": "Fish Audio",
            "model": settings.fish_audio_model,
            "configured": fish_configured,
        },
        "connection": "fastapi",
    }


@router.get("/api/diagnostics")
def diagnostics() -> dict[str, object]:
    try:
        settings = load_settings(require_provider=False)
    except ConfigurationError:
        return {
            "runtime": {"fastapi": True},
            "providers": {},
            "live_connections_tested": False,
            "configuration": "invalid",
        }
    return build_diagnostics(settings)
