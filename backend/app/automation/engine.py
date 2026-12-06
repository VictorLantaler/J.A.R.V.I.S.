from __future__ import annotations

from typing import Any

from backend.app.computer.engine import ComputerEngine
from backend.app.memory.engine import MemoryEngine
from backend.app.research.engine import ResearchEngine, ResearchError
from backend.app.security.engine import SecurityEngine, SecurityState
from backend.app.services.conversation_store import ConversationStore


ALLOWED_ACTIONS = {
    "research_fetch",
    "system_status",
    "system_processes",
    "memory_export",
}


class AutomationError(Exception):
    pass


class AutomationEngine:
    def __init__(
        self,
        store: ConversationStore,
        security: SecurityEngine,
        state: SecurityState,
    ) -> None:
        self.store = store
        self.security = security
        self.state = state

    def create_task(
        self,
        action: str,
        payload: dict[str, Any] | None = None,
        next_run: str | None = None,
    ) -> str:
        if action not in ALLOWED_ACTIONS:
            raise AutomationError("A ação solicitada não está na allowlist.")
        if self.state.stopped:
            raise AutomationError("Operações estão interrompidas pelo STOP global.")
        task_id = self.store.create_automation_task(
            action,
            payload or {},
            next_run,
        )
        self.security.audit(action, 2, False, "pending_approval")
        return task_id

    def approve(self, task_id: str) -> bool:
        if self.state.stopped:
            raise AutomationError("Operações estão interrompidas pelo STOP global.")
        approved = self.store.approve_automation_task(task_id)
        if approved:
            self.security.audit("approve-task", 2, True, task_id)
        return approved

    def cancel(self, task_id: str) -> bool:
        cancelled = self.store.cancel_automation_task(task_id)
        if cancelled:
            self.security.audit("cancel-task", 2, True, task_id)
        return cancelled

    def run(self, task_id: str) -> dict[str, Any]:
        try:
            self.security.authorize(2, True)
        except (PermissionError, ValueError) as error:
            raise AutomationError(str(error)) from error
        task = self.store.get_automation_task(task_id)
        if not task:
            raise AutomationError("Tarefa não encontrada.")
        if not task["approved"] or not task["enabled"]:
            raise AutomationError("A tarefa requer aprovação antes da execução.")
        if not self.store.start_automation_task(task_id):
            raise AutomationError("A tarefa já está em execução ou não pode ser iniciada.")

        payload = task["payload"]
        action = task["action"]
        try:
            if action == "system_status":
                result = ComputerEngine().system_status()
            elif action == "system_processes":
                limit = int(payload.get("limit", 25))
                result = {"processes": ComputerEngine().list_processes(limit)}
            elif action == "research_fetch":
                url = str(payload.get("url", "")).strip()
                if not url:
                    raise AutomationError("A tarefa de pesquisa não inclui uma URL.")
                result = ResearchEngine().fetch(url)
            elif action == "memory_export":
                conversation_id = str(payload.get("conversation_id", "")).strip()
                if not conversation_id:
                    raise AutomationError("A exportação requer conversation_id.")
                result = MemoryEngine(self.store).export_conversation(conversation_id)
            else:
                raise AutomationError("A ação solicitada não está disponível.")
        except Exception as error:
            self.store.record_automation_execution(
                task_id,
                {"error": str(error)},
                "failed",
            )
            self.security.audit(action, 2, True, "failed")
            raise AutomationError(str(error)) from error

        self.store.record_automation_execution(task_id, result, "success")
        self.security.audit(action, 2, True, "success")
        return result
