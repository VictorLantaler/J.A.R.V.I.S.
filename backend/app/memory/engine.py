from __future__ import annotations

import re
from typing import Any

from backend.app.services.conversation_store import ConversationStore


SENSITIVE_MEMORY_PATTERN = re.compile(
    r"(api[_ -]?key|password|secret|token|access[_ -]?token|credential)",
    re.IGNORECASE,
)


class MemoryEngine:
    """Coordinates short-term conversation context and authorized local memories."""

    def __init__(
        self,
        store: ConversationStore,
        *,
        short_term_limit: int = 20,
        scope: str = "personal",
    ) -> None:
        if short_term_limit < 1:
            raise ValueError("O limite do contexto curto deve ser positivo.")
        self.store = store
        self.short_term_limit = short_term_limit
        self.scope = scope

    def resolve_conversation(self, conversation_id: str | None) -> str:
        if conversation_id:
            if not self.store.conversation_exists(conversation_id):
                raise KeyError("A conversa solicitada não existe.")
            return conversation_id
        return self.store.get_or_create_default()

    def get_short_term_context(self, conversation_id: str) -> list[dict[str, Any]]:
        return self.store.get_history(conversation_id, self.short_term_limit)

    def record_turn(
        self,
        conversation_id: str,
        prompt: str,
        answer: str,
    ) -> None:
        if not prompt.strip():
            raise ValueError("O pedido não pode estar vazio.")
        if not answer.strip():
            raise ValueError("A resposta não pode estar vazia.")
        self.store.append_turn(conversation_id, prompt.strip(), answer.strip())

    def clear_short_term(self, conversation_id: str) -> None:
        self.store.clear(conversation_id)

    def remember(self, key: str, value: str) -> None:
        normalized_key = key.strip()
        normalized_value = value.strip()
        if not normalized_key or not normalized_value:
            raise ValueError("A chave e o valor da memória são obrigatórios.")
        if (
            SENSITIVE_MEMORY_PATTERN.search(normalized_key)
            or SENSITIVE_MEMORY_PATTERN.search(normalized_value)
        ):
            raise ValueError(
                "Chaves, tokens e palavras-passe não podem ser guardados na memória."
            )
        self.store.set_memory(self.scope, normalized_key, normalized_value)

    def recall(self, key: str) -> str | None:
        return self.store.get_memory(self.scope, key.strip())

    def list_memories(self) -> list[dict[str, str]]:
        return self.store.list_memory(self.scope)

    def forget(self, key: str) -> bool:
        return self.store.delete_memory(self.scope, key.strip())

    def export_conversation(self, conversation_id: str) -> dict[str, Any]:
        exported = self.store.export_conversation(conversation_id)
        if not exported:
            raise KeyError("A conversa solicitada não existe.")
        return exported
