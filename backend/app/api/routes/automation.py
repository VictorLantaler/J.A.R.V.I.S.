from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.app.automation.engine import AutomationEngine, AutomationError
from backend.app.config import ConfigurationError, load_settings
from backend.app.security import GLOBAL_SECURITY_STATE
from backend.app.security.engine import SecurityEngine
from backend.app.services.conversation_store import ConversationStore


class AutomationRequest(BaseModel):
    action: str
    payload: dict[str, object] = Field(default_factory=dict)
    next_run: str | None = None


router = APIRouter(prefix="/api/automation", tags=["automation"])


def _engine() -> AutomationEngine:
    try:
        settings = load_settings(require_provider=False)
    except ConfigurationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    store = ConversationStore(settings.database_path)
    security = SecurityEngine(store, GLOBAL_SECURITY_STATE)
    return AutomationEngine(store, security, GLOBAL_SECURITY_STATE)


@router.get("/tasks")
def list_tasks() -> dict[str, object]:
    store = _engine().store
    return {
        "tasks": store.list_automation_tasks(),
        "history": store.list_automation_executions(),
        "stats": store.automation_task_stats(),
    }


@router.post("/tasks")
def create_task(request: AutomationRequest) -> dict[str, str]:
    try:
        task_id = _engine().create_task(
            request.action,
            request.payload,
            request.next_run,
        )
    except AutomationError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    return {"task_id": task_id}


@router.post("/tasks/{task_id}/approve")
def approve_task(task_id: str) -> dict[str, bool]:
    try:
        approved = _engine().approve(task_id)
    except AutomationError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    if not approved:
        raise HTTPException(status_code=404, detail="Tarefa não encontrada.")
    return {"approved": True}


@router.post("/tasks/{task_id}/run")
def run_task(task_id: str) -> dict[str, object]:
    try:
        return {"result": _engine().run(task_id)}
    except AutomationError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


@router.post("/tasks/{task_id}/cancel")
def cancel_task(task_id: str) -> dict[str, bool]:
    try:
        cancelled = _engine().cancel(task_id)
    except AutomationError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    if not cancelled:
        raise HTTPException(status_code=404, detail="Tarefa não encontrada.")
    return {"cancelled": True}
