from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from backend.app.config import ConfigurationError, load_settings
from backend.app.services.fish_audio import FishAudioClient


router = APIRouter(tags=["audio"])


@router.get("/api/audio/{audio_id}")
def get_audio(audio_id: str) -> Response:
    try:
        settings = load_settings()
        fish = FishAudioClient(
            settings,
            settings.database_path.parent / "audio",
        )
    except ConfigurationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error

    audio = fish.get_audio(audio_id)
    if audio is None:
        raise HTTPException(status_code=404, detail="Este áudio expirou.")
    return Response(content=audio, media_type="audio/mpeg")
