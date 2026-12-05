from fastapi import APIRouter, HTTPException

from backend.app.config import ConfigurationError, load_settings
from backend.app.services.conversation_store import ConversationStore


router = APIRouter(prefix="/api/conversations", tags=["conversations"])


def _store() -> ConversationStore:
    try:
        settings = load_settings()
    except ConfigurationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    return ConversationStore(settings.database_path)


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
    _store().clear(conversation_id)
    return {"cleared": True}
