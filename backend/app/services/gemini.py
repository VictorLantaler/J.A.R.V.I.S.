from __future__ import annotations

import json
import time
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

from backend.app.config import Settings


REQUEST_TIMEOUT_SECONDS = 60
MAX_SERVICE_ATTEMPTS = 3
SYSTEM_INSTRUCTION = (
    "Você é J.A.R.V.I.S., um assistente pessoal prestativo. "
    "Responda em português brasileiro, com clareza e concisão. "
    "Não afirme que executou ações fora das capacidades disponíveis."
)


class ServiceError(Exception):
    """Raised when a configured remote service cannot fulfill a request."""


def _error_message(response_body: bytes, service: str) -> str:
    try:
        response = json.loads(response_body)
    except (UnicodeDecodeError, json.JSONDecodeError):
        return f"{service} retornou um erro sem detalhes legíveis."

    if isinstance(response, dict):
        error = response.get("error")
        if isinstance(error, dict) and isinstance(error.get("message"), str):
            return error["message"]
        if isinstance(response.get("message"), str):
            return response["message"]
    return f"{service} retornou uma resposta de erro."


def post_json(
    url: str,
    payload: dict[str, Any],
    headers: dict[str, str],
    service: str,
) -> bytes:
    request = Request(
        url,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    for attempt in range(MAX_SERVICE_ATTEMPTS):
        try:
            with urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
                return response.read()
        except HTTPError as error:
            response_body = error.read()
            if error.code == 503 and attempt < MAX_SERVICE_ATTEMPTS - 1:
                error.close()
                time.sleep(2**attempt)
                continue
            attempts = (
                f" após {MAX_SERVICE_ATTEMPTS} tentativas"
                if error.code == 503
                else ""
            )
            message = _error_message(response_body, service)
            error.close()
            raise ServiceError(
                f"{service} respondeu HTTP {error.code}{attempts}: {message}"
            ) from error
        except (TimeoutError, URLError) as error:
            raise ServiceError(
                f"Não foi possível conectar ao {service}. "
                "Verifique a conexão e tente novamente."
            ) from error

    raise ServiceError(f"{service} não respondeu após {MAX_SERVICE_ATTEMPTS} tentativas.")


class GeminiClient:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def ask(
        self,
        prompt: str,
        history: list[dict[str, Any]] | None = None,
    ) -> str:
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
        return text
