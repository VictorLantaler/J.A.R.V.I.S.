from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.app.config import ConfigurationError, load_settings
from backend.app.memory.engine import MemoryEngine
from backend.app.services.conversation_store import ConversationStore


class MemoryRequest(BaseModel):
    key: str = Field(min_length=1, max_length=200)
    value: str = Field(min_length=1, max_length=4000)


router = APIRouter(prefix="/api/memory", tags=["memory"])


def _memory() -> MemoryEngine:
    try:
        settings = load_settings(require_provider=False)
    except ConfigurationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    return MemoryEngine(ConversationStore(settings.database_path))


@router.get("")
def list_memory() -> dict[str, object]:
    return {"memories": _memory().list_memories()}


@router.post("")
def remember(request: MemoryRequest) -> dict[str, bool]:
    try:
        _memory().remember(request.key, request.value)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    return {"saved": True}


@router.delete("/{key}")
def forget(key: str) -> dict[str, bool]:
    return {"deleted": _memory().forget(key)}
