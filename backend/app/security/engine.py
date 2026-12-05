from __future__ import annotations

import threading
import re

from backend.app.services.conversation_store import ConversationStore


class SecurityState:
    def __init__(self) -> None:
        self._stopped = False
        self._lock = threading.Lock()

    @property
    def stopped(self) -> bool:
        with self._lock:
            return self._stopped

    def stop(self) -> None:
        with self._lock:
            self._stopped = True

    def resume(self) -> None:
        with self._lock:
            self._stopped = False


class SecurityEngine:
    def __init__(self, store: ConversationStore, state: SecurityState) -> None:
        self.store = store
        self.state = state

    def audit(
        self,
        action: str,
        level: int,
        approved: bool,
        outcome: str,
    ) -> None:
        if level not in {1, 2, 3}:
            raise ValueError("Nível de segurança inválido.")
        secret_patterns = (
            r"(?i)(authorization|api[_ -]?key|access[_ -]?token|password|secret)\s*[:=]\s*[^\n,;]*",
        )
        sanitized = outcome
        for pattern in secret_patterns:
            sanitized = re.sub(pattern, r"\1=[redacted]", sanitized)
        self.store.record_security_audit(action, level, approved, sanitized)

    def authorize(self, level: int, approved: bool) -> None:
        if self.state.stopped:
            raise PermissionError("Operações estão interrompidas pelo STOP global.")
        if level not in {1, 2, 3}:
            raise ValueError("Nível de segurança inválido.")
        if level == 3:
            raise PermissionError("Operações de nível 3 estão bloqueadas.")
        if level == 2 and not approved:
            raise PermissionError("A operação requer confirmação humana.")

    def stop(self) -> dict[str, object]:
        self.state.stop()
        self.audit("global-stop", 1, True, "activated")
        return {"stopped": True}

    def resume(self) -> dict[str, object]:
        self.state.resume()
        self.audit("global-resume", 2, True, "activated")
        return {"stopped": False}

    def status(self) -> dict[str, object]:
        return {
            "stopped": self.state.stopped,
            "levels": {
                "1": "consulta autorizada",
                "2": "confirmação humana",
                "3": "bloqueado",
            },
        }
