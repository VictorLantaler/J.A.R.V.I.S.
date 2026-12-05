from fastapi import APIRouter

from backend.app.config import ConfigurationError, load_settings


router = APIRouter(tags=["status"])


@router.get("/api/status")
def get_status() -> dict[str, object]:
    try:
        settings = load_settings()
    except ConfigurationError:
        return {
            "ai": {
                "provider": "Gemini",
                "model": "gemini-4-hydrogen",
                "configured": False,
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
            "model": settings.gemini_model,
            "configured": True,
        },
        "voice": {
            "provider": "Fish Audio",
            "model": settings.fish_audio_model,
            "configured": fish_configured,
        },
        "connection": "fastapi",
    }
