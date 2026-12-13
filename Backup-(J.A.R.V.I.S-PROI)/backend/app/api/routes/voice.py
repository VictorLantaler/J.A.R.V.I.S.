from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.app.config import ConfigurationError, load_settings
from backend.app.services.provider_http import ServiceError
from backend.app.voice.engine import VoiceEngine


class VoiceRequest(BaseModel):
    text: str = Field(min_length=1, max_length=4000)


router = APIRouter(prefix="/api/voice", tags=["voice"])


def _engine(require_provider: bool = False) -> VoiceEngine:
    try:
        settings = load_settings(require_provider=require_provider)
    except ConfigurationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    return VoiceEngine(settings)


@router.get("/status")
def voice_status() -> dict[str, object]:
    return _engine().status()


@router.post("/synthesize")
def synthesize(request: VoiceRequest) -> dict[str, str]:
    try:
        audio_id, _ = _engine().synthesize(request.text)
    except ServiceError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error
    return {"audio_url": f"/api/audio/{audio_id}"}
