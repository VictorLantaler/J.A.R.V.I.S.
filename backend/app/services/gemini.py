from __future__ import annotations

import json
from typing import Any
from urllib.parse import quote

from backend.app.config import Settings
from backend.app.services.provider_http import ServiceError, post_json
SYSTEM_INSTRUCTION = (
    "Você é J.A.R.V.I.S., um assistente pessoal prestativo. "
    "Responda em português brasileiro, com clareza e concisão. "
    "Não afirme que executou ações fora das capacidades disponíveis."
)


class GeminiClient:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def ask(
        self,
        prompt: str,
        history: list[dict[str, Any]] | None = None,
    ) -> str:
        answer, _ = self.ask_with_metadata(prompt, history)
        return answer

    def ask_with_metadata(
        self,
        prompt: str,
        history: list[dict[str, Any]] | None = None,
    ) -> tuple[str, str]:
        model = quote(self._settings.gemini_model, safe="")
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model}:generateContent"
        )
        contents = [*(history or []), {"role": "user", "parts": [{"text": prompt}]}]
        payload = {
            "systemInstruction": {"parts": [{"text": SYSTEM_INSTRUCTION}]},
            "contents": contents,
        }
        response_body = post_json(
            url,
            payload,
            {
                "Content-Type": "application/json",
                "x-goog-api-key": self._settings.ai_api_key,
            },
            "Gemini",
            secret=self._settings.ai_api_key,
        )

        try:
            response = json.loads(response_body)
        except (UnicodeDecodeError, json.JSONDecodeError) as error:
            raise ServiceError("Gemini retornou uma resposta inválida.") from error

        if not isinstance(response, dict):
            raise ServiceError("Gemini retornou uma resposta inválida.")

        candidates = response.get("candidates")
        if not isinstance(candidates, list) or not candidates:
            feedback = response.get("promptFeedback")
            reason = feedback.get("blockReason") if isinstance(feedback, dict) else None
            detail = f" Motivo informado: {reason}." if reason else ""
            raise ServiceError(f"Gemini não retornou uma resposta.{detail}")

        content = candidates[0].get("content")
        parts = content.get("parts") if isinstance(content, dict) else None
        if not isinstance(parts, list):
            raise ServiceError("Gemini retornou uma resposta sem texto.")

        text = "\n".join(
            part["text"]
            for part in parts
            if isinstance(part, dict) and isinstance(part.get("text"), str)
        ).strip()
        if not text:
            raise ServiceError("Gemini retornou uma resposta sem texto.")
        actual_model = response.get("modelVersion")
        return text, actual_model if isinstance(actual_model, str) else self._settings.gemini_model
