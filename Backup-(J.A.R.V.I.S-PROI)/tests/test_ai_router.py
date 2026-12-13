from __future__ import annotations

import io
import json
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any
from unittest.mock import Mock
from urllib.error import HTTPError

import pytest

from backend.app.config import Settings, load_settings
from backend.app.core.orchestrator import CoreOrchestrator
from backend.app.memory.engine import MemoryEngine
from backend.app.services.conversation_store import ConversationStore
from backend.app.services import ai_router, provider_http
from backend.app.services.ai_router import (
    AIProviderRouter,
    DeepSeekClient,
    OllamaClient,
    OpenAIClient,
    ProviderRoutingError,
)
from backend.app.services.provider_http import ServiceError, post_json


def make_settings(**overrides: Any) -> Settings:
    values: dict[str, Any] = {
        "provider": "auto",
        "ai_api_key": "gemini-test-key",
        "gemini_model": "gemini-unit-model",
        "deepseek_api_key": "deepseek-test-key",
        "deepseek_model": "deepseek-unit-model",
        "openai_api_key": "openai-test-key",
        "openai_model": "openai-unit-model",
        "ollama_model": "ollama-unit-model",
        "ollama_host": "http://127.0.0.1:11434",
    }
    values.update(overrides)
    return Settings(**values)


def json_bytes(value: dict[str, Any]) -> bytes:
    return json.dumps(value).encode("utf-8")


def test_memory_engine_limits_short_term_context_and_persists_turns() -> None:
    with tempfile.TemporaryDirectory() as directory:
        store = ConversationStore(Path(directory) / "memory.sqlite3")
        memory = MemoryEngine(store, short_term_limit=4)
        conversation_id = store.create_conversation()

        for index in range(5):
            memory.record_turn(conversation_id, f"Pergunta {index}", f"Resposta {index}")

        context = memory.get_short_term_context(conversation_id)

        assert len(context) == 4
        assert context[0]["parts"][0]["text"] == "Pergunta 3"
        assert context[-1]["parts"][0]["text"] == "Resposta 4"

        reloaded = MemoryEngine(
            ConversationStore(Path(directory) / "memory.sqlite3"),
            short_term_limit=4,
        )
        assert reloaded.resolve_conversation(conversation_id) == conversation_id
        assert len(reloaded.get_short_term_context(conversation_id)) == 4


def test_memory_engine_authorizes_local_memory_and_rejects_secrets() -> None:
    with tempfile.TemporaryDirectory() as directory:
        memory = MemoryEngine(
            ConversationStore(Path(directory) / "memory.sqlite3")
        )

        memory.remember("idioma preferido", "Português")
        assert memory.recall("idioma preferido") == "Português"
        assert memory.list_memories()[0]["key"] == "idioma preferido"
        assert memory.forget("idioma preferido") is True
        assert memory.recall("idioma preferido") is None

        with pytest.raises(ValueError, match="não podem ser guardados"):
            memory.remember("api_key", "secret-value")


def test_memory_engine_exports_and_clears_one_conversation() -> None:
    with tempfile.TemporaryDirectory() as directory:
        store = ConversationStore(Path(directory) / "memory.sqlite3")
        memory = MemoryEngine(store)
        first = store.create_conversation("Primeira")
        second = store.create_conversation("Segunda")
        memory.record_turn(first, "A", "B")
        memory.record_turn(second, "C", "D")

        exported = memory.export_conversation(first)

        assert exported["conversation"]["title"] == "Primeira"
        assert [message["role"] for message in exported["messages"]] == ["user", "assistant"]
        memory.clear_short_term(first)
        assert memory.get_short_term_context(first) == []
        assert len(memory.get_short_term_context(second)) == 2


def test_core_orchestrator_validates_and_delegates_chat() -> None:
    class FakeRouter:
        def __init__(self) -> None:
            self.args: tuple[Any, ...] | None = None

        def route(
            self,
            prompt: str,
            history: list[dict[str, Any]],
            settings: Settings,
            requested_provider: str,
        ) -> ai_router.ProviderReply:
            self.args = (prompt, history, settings, requested_provider)
            return ai_router.ProviderReply(
                provider="openai",
                model="openai-unit-model",
                text="Resposta do Orchestrator",
                latency_ms=12.5,
            )

    fake_router = FakeRouter()
    orchestrator = CoreOrchestrator(fake_router)
    settings = make_settings()
    result = orchestrator.execute_chat(
        "  Olá  ",
        [{"role": "user", "parts": [{"text": "Anterior"}]}],
        settings,
        "openai",
    )

    assert result.text == "Resposta do Orchestrator"
    assert fake_router.args is not None
    assert fake_router.args[0] == "Olá"
    assert fake_router.args[1] == [{"role": "user", "parts": [{"text": "Anterior"}]}]
    assert fake_router.args[2] is settings
    assert fake_router.args[3] == "openai"

    with pytest.raises(ValueError, match="não pode estar vazio"):
        orchestrator.execute_chat("   ", [], settings)


@pytest.mark.parametrize(
    ("provider", "client_type", "configured_key", "model_key"),
    [
        ("deepseek", DeepSeekClient, "deepseek_api_key", "deepseek_model"),
        ("openai", OpenAIClient, "openai_api_key", "openai_model"),
        ("ollama", OllamaClient, "ollama_model", "ollama_model"),
    ],
)
def test_provider_adapter_uses_its_configured_model_and_normalizes_text(
    monkeypatch: pytest.MonkeyPatch,
    provider: str,
    client_type: type[Any],
    configured_key: str,
    model_key: str,
) -> None:
    settings = make_settings()
    captured: dict[str, Any] = {}
    actual_model = f"{provider}-server-model"

    def fake_post_json(url: str, payload: dict[str, Any], headers: dict[str, str], service: str, **kwargs: Any) -> bytes:
        captured.update(url=url, payload=payload, headers=headers, service=service, kwargs=kwargs)
        if provider == "openai":
            return json_bytes({
                "model": actual_model,
                "output_text": "  normalized answer  ",
            })
        if provider == "ollama":
            return json_bytes({
                "model": actual_model,
                "message": {"role": "assistant", "content": "  normalized answer  "},
            })
        return json_bytes({
            "model": actual_model,
            "choices": [{"message": {"content": "  normalized answer  "}}],
        })

    monkeypatch.setattr(ai_router, "post_json", fake_post_json)
    client = client_type(settings)
    answer, model = client.ask(
        "hello",
        [{"role": "user", "parts": [{"text": "previous"}]}],
    )

    assert answer == "normalized answer"
    assert model == actual_model
    assert captured["payload"]["model"] == getattr(settings, model_key)
    if provider == "openai":
        assert captured["payload"]["input"][-1]["content"] == "hello"
    else:
        assert captured["payload"]["messages"][-1]["content"] == "hello"
    if provider == "ollama":
        assert captured["url"] == "http://127.0.0.1:11434/api/chat"
        assert captured["payload"]["stream"] is False
        assert "Authorization" not in captured["headers"]
    else:
        assert captured["kwargs"]["secret"] == getattr(settings, configured_key)


def test_gemini_adapter_uses_configured_model_and_extracts_actual_model(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = make_settings()
    client = ai_router.GeminiProviderClient(settings)
    monkeypatch.setattr(
        client._client,
        "ask_with_metadata",
        Mock(return_value=("Gemini reply", "gemini-server-version")),
    )
    answer, model = client.ask("hello", [])
    assert answer == "Gemini reply"
    assert model == "gemini-server-version"
    client._client.ask_with_metadata.assert_called_once_with("hello", [])


@pytest.mark.parametrize(
    ("provider", "key", "model"),
    [
        ("gemini", "GEMINI_API_KEY", "GEMINI_MODEL"),
        ("deepseek", "DEEPSEEK_API_KEY", "DEEPSEEK_MODEL"),
        ("openai", "OPENAI_API_KEY", "OPENAI_MODEL"),
        ("ollama", "OLLAMA_MODEL", "OLLAMA_MODEL"),
    ],
)
def test_settings_load_each_provider_and_configured_model(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    provider: str,
    key: str,
    model: str,
) -> None:
    for env_key in (
        "AI_PROVIDER", "AI_API_KEY", "GEMINI_API_KEY", "DEEPSEEK_API_KEY",
        "OPENAI_API_KEY", "OLLAMA_MODEL", "GEMINI_MODEL", "DEEPSEEK_MODEL",
        "OPENAI_MODEL", "OLLAMA_HOST",
    ):
        monkeypatch.delenv(env_key, raising=False)
    env_file = tmp_path / ".env"
    value = f"{provider}-model"
    if provider == "ollama":
        configuration = f"OLLAMA_MODEL={value}\n"
    else:
        configuration = f"{key}=unit-test-key\n{model}={value}\n"
    env_file.write_text(f"AI_PROVIDER={provider}\n{configuration}", encoding="utf-8")
    settings = load_settings(env_file)
    assert settings.provider == provider
    assert settings.model_for(provider) == value
    assert settings.is_provider_configured(provider)


def test_rejects_incomplete_configuration_and_unavailable_manual_selection() -> None:
    settings = make_settings(
        ai_api_key="",
        deepseek_api_key="",
        openai_api_key="",
        ollama_model="",
    )
    router = AIProviderRouter()
    with pytest.raises(ProviderRoutingError, match="Nenhum fornecedor") as error:
        router.route("hello", [], settings)
    assert error.value.status_code == 503

    configured = Settings(
        provider="auto",
        ai_api_key="",
        gemini_model="gemini-unit-model",
    )
    with pytest.raises(ProviderRoutingError, match="não está configurado"):
        router.route("hello", [], configured, requested_provider="openai")


@pytest.mark.parametrize("provider", ("gemini", "deepseek", "openai", "ollama"))
def test_manual_selection_routes_to_requested_provider(
    monkeypatch: pytest.MonkeyPatch,
    provider: str,
) -> None:
    calls: list[str] = []

    class FakeClient:
        def __init__(self, provider: str) -> None:
            self.provider = provider
            self.prompt = ""
            self.history: list[dict[str, Any]] = []

        def ask(self, prompt: str, history: list[dict[str, Any]]) -> tuple[str, str]:
            calls.append(self.provider)
            self.prompt = prompt
            self.history = history
            return f"reply from {self.provider}", f"{self.provider}-actual"

    clients = {
        provider_name: FakeClient(provider_name)
        for provider_name in ("gemini", "deepseek", "openai", "ollama")
    }

    def create_clients(settings: Settings) -> dict[str, FakeClient]:
        assert settings.provider == "auto"
        return clients

    monkeypatch.setattr(ai_router, "provider_clients", create_clients)
    reply = AIProviderRouter().route(
        "hello",
        [],
        make_settings(),
        requested_provider=provider,
    )
    assert calls == [provider]
    assert reply.provider == provider
    assert reply.model == f"{provider}-actual"
    assert reply.text == f"reply from {provider}"
    assert reply.latency_ms >= 0
    assert clients[provider].prompt == "hello"
    assert clients[provider].history == []


def test_automatic_routing_alternates_between_configured_providers(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class FakeClient:
        def __init__(self, provider: str) -> None:
            self.provider = provider

        def ask(self, prompt: str, history: list[dict[str, Any]]) -> tuple[str, str]:
            assert prompt == "hello"
            assert history == []
            return self.provider, f"{self.provider}-model"

    def create_clients(settings: Settings) -> dict[str, FakeClient]:
        assert settings.provider == "auto"
        return {
            "gemini": FakeClient("gemini"),
            "openai": FakeClient("openai"),
        }

    monkeypatch.setattr(ai_router, "provider_clients", create_clients)
    router = AIProviderRouter()
    replies = [router.route("hello", [], make_settings()) for _ in range(4)]
    assert [reply.provider for reply in replies] == [
        "gemini", "openai", "gemini", "openai",
    ]


def test_falls_back_when_selected_provider_fails(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class FailedClient:
        def ask(self, prompt: str, history: list[dict[str, Any]]) -> tuple[str, str]:
            raise ServiceError(f"{prompt} unavailable; history={len(history)}")

    class GoodClient:
        def ask(self, prompt: str, history: list[dict[str, Any]]) -> tuple[str, str]:
            assert prompt == "hello"
            assert history == []
            return "fallback answer", "openai-actual-model"

    def create_clients(settings: Settings) -> dict[str, Any]:
        assert settings.provider == "auto"
        return {"deepseek": FailedClient(), "openai": GoodClient()}

    monkeypatch.setattr(ai_router, "provider_clients", create_clients)
    result = AIProviderRouter().route(
        "hello",
        [],
        make_settings(),
        requested_provider="deepseek",
    )
    assert result.provider == "openai"
    assert result.model == "openai-actual-model"
    assert result.text == "fallback answer"


def test_all_provider_failures_are_reported_without_credentials(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    secret = "secret-that-must-not-leak"

    class FailedClient:
        def ask(self, prompt: str, history: list[dict[str, Any]]) -> tuple[str, str]:
            raise ServiceError(f"Bad key {secret}; prompt={prompt}; history={len(history)}")

    settings = make_settings(deepseek_api_key=secret)

    def create_clients(config: Settings) -> dict[str, FailedClient]:
        assert config.deepseek_api_key == secret
        return {"deepseek": FailedClient()}

    monkeypatch.setattr(ai_router, "provider_clients", create_clients)
    with pytest.raises(ProviderRoutingError) as error:
        AIProviderRouter().route("hello", [], settings)
    assert secret not in str(error.value)


def test_concurrent_auto_routing_is_thread_safe_and_returns_normalized_replies(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class SlowClient:
        def __init__(self, provider: str) -> None:
            self.provider = provider

        def ask(self, prompt: str, history: list[dict[str, Any]]) -> tuple[str, str]:
            time.sleep(0.005)
            return f"answer-{self.provider}-{prompt}-{len(history)}", f"model-{self.provider}"

    def create_clients(settings: Settings) -> dict[str, SlowClient]:
        assert settings.provider == "auto"
        return {
            "gemini": SlowClient("gemini"),
            "deepseek": SlowClient("deepseek"),
        }

    monkeypatch.setattr(ai_router, "provider_clients", create_clients)
    router = AIProviderRouter()
    with ThreadPoolExecutor(max_workers=8) as executor:
        replies = list(
            executor.map(
                lambda index: router.route(f"message-{index}", [], make_settings()),
                range(32),
            )
        )
    assert len(replies) == 32
    assert all(reply.text.startswith("answer-") for reply in replies)
    assert all(reply.model.startswith("model-") for reply in replies)
    counts = {
        provider: sum(reply.provider == provider for reply in replies)
        for provider in ("gemini", "deepseek")
    }
    assert abs(counts["gemini"] - counts["deepseek"]) <= 1


def test_post_json_retries_503_with_bounded_backoff_and_redacts_key(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    secret = "do-not-leak-api-key"
    attempts = 0

    def fake_urlopen(request: Any, timeout: int) -> Any:
        nonlocal attempts
        attempts += 1
        assert request.full_url == "https://provider.test"
        assert timeout == provider_http.REQUEST_TIMEOUT_SECONDS
        if attempts < 3:
            raise HTTPError(
                "https://provider.test",
                503,
                "Unavailable",
                {},
                io.BytesIO(
                    json_bytes({"error": {"message": f"Invalid {secret}"}})
                ),
            )

        class FakeResponse(io.BytesIO):
            def __enter__(self) -> FakeResponse:
                return self

            def __exit__(self, *args: Any) -> None:
                del args
                self.close()

        return FakeResponse(b'{"ok":true}')

    sleeps: list[int] = []
    monkeypatch.setattr(provider_http, "urlopen", fake_urlopen)
    monkeypatch.setattr(provider_http.time, "sleep", sleeps.append)
    body = post_json(
        "https://provider.test",
        {},
        {},
        "Provider",
        secret=secret,
    )
    assert json.loads(body) == {"ok": True}
    assert attempts == 3
    assert sleeps == [1, 2]


def test_post_json_timeout_and_exhausted_retries_fail_explicitly(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        provider_http,
        "urlopen",
        Mock(side_effect=TimeoutError("slow")),
    )
    with pytest.raises(ServiceError, match="Não foi possível conectar"):
        post_json("https://provider.test", {}, {}, "Provider")

    def unavailable() -> None:
        raise HTTPError(
            "https://provider.test",
            503,
            "Unavailable",
            {},
            io.BytesIO(b'{"error":{"message":"High demand"}}'),
        )

    calls = 0

    def counted_unavailable(request: Any, timeout: int) -> None:
        nonlocal calls
        calls += 1
        assert request.full_url == "https://provider.test"
        assert timeout == provider_http.REQUEST_TIMEOUT_SECONDS
        unavailable()

    monkeypatch.setattr(provider_http, "urlopen", counted_unavailable)
    retry_delays: list[int] = []

    def record_delay(seconds: int) -> None:
        retry_delays.append(seconds)

    monkeypatch.setattr(provider_http.time, "sleep", record_delay)
    with pytest.raises(ServiceError, match="HTTP 503 após 3 tentativas"):
        post_json("https://provider.test", {}, {}, "Provider")
    assert calls == provider_http.MAX_SERVICE_ATTEMPTS
    assert retry_delays == [1, 2]


@pytest.mark.parametrize(
    ("provider", "body"),
    [
        ("deepseek", {"choices": [{"message": {"content": " "}}]}),
        ("openai", {"output_text": ""}),
        ("ollama", {"message": {"content": ""}}),
    ],
)
def test_adapters_reject_empty_or_unavailable_provider_responses(
    monkeypatch: pytest.MonkeyPatch,
    provider: str,
    body: dict[str, Any],
) -> None:
    def fake_post_json(*args: Any, **kwargs: Any) -> bytes:
        assert args[3].lower() == provider
        if provider == "ollama":
            assert "secret" not in kwargs
        else:
            assert kwargs["secret"] == getattr(make_settings(), f"{provider}_api_key")
        return json_bytes(body)

    monkeypatch.setattr(ai_router, "post_json", fake_post_json)
    client: Any = {
        "deepseek": DeepSeekClient,
        "openai": OpenAIClient,
        "ollama": OllamaClient,
    }[provider](make_settings())
    with pytest.raises(ServiceError, match="sem texto"):
        client.ask("hello", [])
