from fastapi import APIRouter

from backend.app.config import load_settings
from backend.app.security import GLOBAL_SECURITY_STATE
from backend.app.security.engine import SecurityEngine
from backend.app.services.conversation_store import ConversationStore


router = APIRouter(prefix="/api/security", tags=["security"])


def _engine() -> SecurityEngine:
    settings = load_settings(require_provider=False)
    store = ConversationStore(settings.database_path)
    return SecurityEngine(store, GLOBAL_SECURITY_STATE)


@router.get("/status")
def status() -> dict[str, object]:
    return _engine().status()


@router.post("/stop")
def stop() -> dict[str, object]:
    return _engine().stop()


@router.post("/resume")
def resume() -> dict[str, object]:
    return _engine().resume()


@router.get("/audit")
def audit(limit: int = 100) -> dict[str, object]:
    return {"events": _engine().store.list_security_audit(limit)}
