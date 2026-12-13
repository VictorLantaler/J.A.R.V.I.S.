from __future__ import annotations

import json
import threading
import time
from dataclasses import dataclass
from typing import Any, Protocol
from urllib.parse import urlsplit

from backend.app.config import ConfigurationError, Settings
from backend.app.services.gemini import GeminiClient
from backend.app.services.provider_http import ServiceError, post_json


PROVIDER_ORDER = ("gemini", "deepseek", "openai", "ollama")
SYSTEM_INSTRUCTION = (
    "Você é J.A.R.V.I.S., um assistente pessoal prestativo. "
    "Responda em português brasileiro, com clareza e concisão. "
    "Não afirme que executou ações fora das capacidades disponíveis."
)


@dataclass(frozen=True)
class ProviderReply:
    provider: str
    model: str
    text: str
    latency_ms: float


class ProviderClient(Protocol):
    def ask(
        self,
        prompt: str,
        history: list[dict[str, Any]],
    ) -> tuple[str, str]: ...


class ProviderRoutingError(ServiceError):
    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


def _text_from_messages(history: list[dict[str, Any]]) -> list[dict[str, str]]:
    messages = [{"role": "system", "content": SYSTEM_INSTRUCTION}]
    for item in history:
        role = "assistant" if item.get("role") == "model" else item.get("role", "user")
        parts = item.get("parts", [])
        content = "\n".join(
            part["text"]
            for part in parts
            if isinstance(part, dict) and isinstance(part.get("text"), str)
        )
        if content:
            messages.append({"role": role, "content": content})
    return messages


def _decode_json(body: bytes, provider: str) -> dict[str, Any]:
    try:
        value = json.loads(body)
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise ServiceError(f"{provider} retornou uma resposta JSON inválida.") from error
    if not isinstance(value, dict):
        raise ServiceError(f"{provider} retornou uma resposta inválida.")
    return value


class DeepSeekClient:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def ask(
        self,
        prompt: str,
        history: list[dict[str, Any]],
    ) -> tuple[str, str]:
        return _ask_chat_completions(
            provider="DeepSeek",
            model=self._settings.deepseek_model,
            api_key=self._settings.deepseek_api_key,
            url="https://api.deepseek.com/chat/completions",
            prompt=prompt,
            history=history,
        )


class OpenAIClient:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def ask(
        self,
        prompt: str,
        history: list[dict[str, Any]],
    ) -> tuple[str, str]:
        payload: dict[str, Any] = {
            "model": self._settings.openai_model,
            "instructions": SYSTEM_INSTRUCTION,
            "input": [
                *[
                    {
                        "role": message["role"],
                        "content": message["content"],
                    }
                    for message in _text_from_messages(history)[1:]
                ],
                {"role": "user", "content": prompt},
            ],
        }
        response = post_json(
            "https://api.openai.com/v1/responses",
            payload,
            {
                "Authorization": f"Bearer {self._settings.openai_api_key}",
                "Content-Type": "application/json",
            },
            "OpenAI",
            secret=self._settings.openai_api_key,
        )
        data = _decode_json(response, "OpenAI")
        answer = data.get("output_text")
        if not isinstance(answer, str):
            output = data.get("output", [])
            if isinstance(output, list):
                answer = "\n".join(
                    content["text"]
                    for item in output
                    if isinstance(item, dict)
                    for content in item.get("content", [])
                    if isinstance(content, dict)
                    and content.get("type") == "output_text"
                    and isinstance(content.get("text"), str)
                )
        if not isinstance(answer, str) or not answer.strip():
            raise ServiceError("OpenAI retornou uma resposta sem texto.")
        actual_model = data.get("model")
        return answer.strip(), actual_model if isinstance(actual_model, str) else self._settings.openai_model


class OllamaClient:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def ask(
        self,
        prompt: str,
        history: list[dict[str, Any]],
    ) -> tuple[str, str]:
        parsed = urlsplit(self._settings.ollama_host)
        if (
            parsed.scheme not in {"http", "https"}
            or parsed.hostname not in {"localhost", "127.0.0.1", "::1"}
            or parsed.username
            or parsed.password
            or parsed.query
            or parsed.fragment
        ):
            raise ServiceError(
                "Ollama deve usar um endereço loopback local em OLLAMA_HOST."
            )
        if not self._settings.ollama_model:
            raise ServiceError("OLLAMA_MODEL não está configurado.")
        url = f"{self._settings.ollama_host.rstrip('/')}/api/chat"
        payload = {
            "model": self._settings.ollama_model,
            "messages": [
                *_text_from_messages(history),
                {"role": "user", "content": prompt},
            ],
            "stream": False,
        }
        response = post_json(
            url,
            payload,
            {"Content-Type": "application/json"},
            "Ollama",
            timeout=120,
        )
        data = _decode_json(response, "Ollama")
        message = data.get("message")
        answer = message.get("content") if isinstance(message, dict) else None
        if not isinstance(answer, str) or not answer.strip():
            raise ServiceError("Ollama retornou uma resposta sem texto.")
        actual_model = data.get("model")
        return answer.strip(), actual_model if isinstance(actual_model, str) else self._settings.ollama_model


def _ask_chat_completions(
    *,
    provider: str,
    model: str,
    api_key: str,
    url: str,
    prompt: str,
    history: list[dict[str, Any]],
) -> tuple[str, str]:
    if not api_key:
        raise ConfigurationError(f"A chave de {provider} não está configurada.")
    response = post_json(
        url,
        {
            "model": model,
            "messages": [
                *_text_from_messages(history),
                {"role": "user", "content": prompt},
            ],
        },
        {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        provider,
        secret=api_key,
    )
    data = _decode_json(response, provider)
    choices = data.get("choices")
    answer = (
        choices[0].get("message", {}).get("content")
        if isinstance(choices, list) and choices and isinstance(choices[0], dict)
        else None
    )
    if not isinstance(answer, str) or not answer.strip():
        raise ServiceError(f"{provider} retornou uma resposta sem texto.")
    actual_model = data.get("model")
    return answer.strip(), actual_model if isinstance(actual_model, str) else model


def provider_clients(settings: Settings) -> dict[str, ProviderClient]:
    clients: dict[str, ProviderClient] = {}
    if settings.is_provider_configured("gemini"):
        clients["gemini"] = GeminiProviderClient(settings)
    if settings.is_provider_configured("deepseek"):
        clients["deepseek"] = DeepSeekClient(settings)
    if settings.is_provider_configured("openai"):
        clients["openai"] = OpenAIClient(settings)
    if settings.is_provider_configured("ollama"):
        clients["ollama"] = OllamaClient(settings)
    return clients


class GeminiProviderClient:
    def __init__(self, settings: Settings) -> None:
        self._client = GeminiClient(settings)

    def ask(
        self,
        prompt: str,
        history: list[dict[str, Any]],
    ) -> tuple[str, str]:
        return self._client.ask_with_metadata(prompt, history)


class AIProviderRouter:
    def __init__(self) -> None:
        self._cursor = 0
        self._lock = threading.Lock()

    def _auto_order(self, available: list[str]) -> list[str]:
        with self._lock:
            start = self._cursor % len(available)
            self._cursor = (start + 1) % len(available)
        return available[start:] + available[:start]

    def route(
        self,
        prompt: str,
        history: list[dict[str, Any]],
        settings: Settings,
        requested_provider: str = "auto",
    ) -> ProviderReply:
        clients = provider_clients(settings)
        if (
            requested_provider != "auto"
            and requested_provider not in clients
        ):
            raise ProviderRoutingError(
                f"O fornecedor {requested_provider} não está configurado.",
                status_code=503,
            )
        if not clients:
            raise ProviderRoutingError(
                "Nenhum fornecedor de IA está configurado.",
                status_code=503,
            )
        available = [provider for provider in PROVIDER_ORDER if provider in clients]
        if requested_provider != "auto":
            if requested_provider not in clients:
                raise ProviderRoutingError(
                    f"O fornecedor {requested_provider} não está configurado.",
                    status_code=503,
                )
            fallback = self._auto_order(
                [provider for provider in available if provider != requested_provider]
            ) if len(available) > 1 else []
            candidates = [requested_provider, *fallback]
        else:
            candidates = self._auto_order(available)

        errors: list[str] = []
        for provider in candidates:
            started = time.perf_counter()
            try:
                text, model = clients[provider].ask(prompt, history)
            except (ConfigurationError, ServiceError) as error:
                safe_error = str(error)
                for secret in (
                    settings.ai_api_key,
                    settings.deepseek_api_key,
                    settings.openai_api_key,
                ):
                    if secret:
                        safe_error = safe_error.replace(
                            secret,
                            "[credencial ocultada]",
                        )
                errors.append(f"{provider}: {safe_error}")
                continue
            if not isinstance(text, str) or not text.strip():
                errors.append(f"{provider}: resposta sem texto.")
                continue
            return ProviderReply(
                provider=provider,
                model=model or settings.model_for(provider),
                text=text.strip(),
                latency_ms=round((time.perf_counter() - started) * 1000, 2),
            )
        details = " | ".join(errors)
        raise ProviderRoutingError(
            f"Todos os fornecedores configurados falharam. {details}"
        )
