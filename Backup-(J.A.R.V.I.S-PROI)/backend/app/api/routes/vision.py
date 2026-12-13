from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.app.config import ConfigurationError, load_settings
from backend.app.services.provider_http import ServiceError
from backend.app.vision.engine import VisionEngine, VisionInputError


class VisionRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=4000)
    mime_type: str = Field(min_length=1, max_length=100)
    image_base64: str = Field(min_length=1, max_length=14_000_000)


router = APIRouter(prefix="/api/vision", tags=["vision"])


@router.post("/analyze")
def analyze(request: VisionRequest) -> dict[str, str]:
    try:
        settings = load_settings(require_provider=False)
        answer = VisionEngine(settings).analyze(
            request.prompt,
            request.mime_type,
            request.image_base64,
        )
    except ConfigurationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except VisionInputError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    except ServiceError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error
    return {"answer": answer}
