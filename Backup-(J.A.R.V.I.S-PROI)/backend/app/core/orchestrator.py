from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Protocol

from backend.app.config import Settings
from backend.app.services.ai_router import (
    AIProviderRouter,
    ProviderReply,
)


class ProviderRouter(Protocol):
    def route(
        self,
        prompt: str,
        history: list[dict[str, Any]],
        settings: Settings,
        requested_provider: str = "auto",
    ) -> ProviderReply: ...


@dataclass(frozen=True)
class CoreTask:
    kind: str
    prompt: str
    history: list[dict[str, Any]]
    requested_provider: str = "auto"


class CoreOrchestrator:
    """Coordinates application tasks before delegating them to external systems."""

    def __init__(self, router: ProviderRouter | None = None) -> None:
        self._router = router or AIProviderRouter()

    def execute_chat(
        self,
        prompt: str,
        history: list[dict[str, Any]],
        settings: Settings,
        requested_provider: str = "auto",
    ) -> ProviderReply:
        task = CoreTask(
            kind="chat",
            prompt=prompt.strip(),
            history=list(history),
            requested_provider=requested_provider,
        )
        if not task.prompt:
            raise ValueError("O pedido de chat não pode estar vazio.")
        return self._router.route(
            task.prompt,
            task.history,
            settings,
            task.requested_provider,
        )
