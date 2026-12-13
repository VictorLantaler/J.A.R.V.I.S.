from fastapi import APIRouter, HTTPException

from backend.app.config import ConfigurationError, load_settings
from backend.app.memory.engine import MemoryEngine
from backend.app.services.conversation_store import ConversationStore


router = APIRouter(prefix="/api/conversations", tags=["conversations"])


def _store() -> ConversationStore:
    try:
        settings = load_settings(require_provider=False)
    except ConfigurationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    return ConversationStore(settings.database_path)


def _memory() -> MemoryEngine:
    return MemoryEngine(_store())


@router.get("")
def list_conversations() -> dict[str, object]:
    return {"conversations": _store().list_conversations()}


@router.post("")
def create_conversation() -> dict[str, str]:
    store = _store()
    conversation_id = store.create_conversation()
    return {"conversation_id": conversation_id}


@router.post("/{conversation_id}/reset")
def reset_conversation(conversation_id: str) -> dict[str, bool]:
    memory = _memory()
    if not memory.store.conversation_exists(conversation_id):
        raise HTTPException(
            status_code=404,
            detail={"code": "CONVERSATION_NOT_FOUND", "message": "A conversa solicitada não existe.", "retryable": False},
        )
    memory.clear_short_term(conversation_id)
    return {"cleared": True}


@router.get("/{conversation_id}/export")
def export_conversation(conversation_id: str) -> dict[str, object]:
    try:
        return _memory().export_conversation(conversation_id)
    except KeyError as error:
        raise HTTPException(
            status_code=404,
            detail={"code": "CONVERSATION_NOT_FOUND", "message": str(error), "retryable": False},
        ) from error
