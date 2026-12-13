from __future__ import annotations

import time
from collections.abc import Callable
from typing import Any

import pytest

from backend.app.config import ConfigurationError, load_settings
from backend.app.services.ai_router import provider_clients


pytestmark = pytest.mark.integration
PROVIDERS = ("deepseek", "openai", "gemini", "ollama")


@pytest.mark.parametrize("provider", PROVIDERS)
def test_live_provider_inference(
    provider: str,
    record_provider_result: Callable[[dict[str, Any]], None],
) -> None:
    try:
        settings = load_settings(require_provider=False)
    except ConfigurationError as error:
        pytest.skip(str(error))

    if not settings.is_provider_configured(provider):
        record_provider_result({
            "provider": provider,
            "status": "not_configured",
            "model": None,
            "latency_ms": None,
            "error": "Provider credentials/model are not configured.",
        })
        pytest.skip(f"{provider} is not configured.")

    client = provider_clients(settings)[provider]
    started = time.perf_counter()
    try:
        answer, actual_model = client.ask(
            "Responda apenas com a palavra OK.",
            [],
        )
        latency_ms = round((time.perf_counter() - started) * 1000, 2)
        if not answer.strip():
            raise AssertionError("Provider returned empty text.")
        if not actual_model:
            raise AssertionError("Provider response did not report a model.")
        record_provider_result({
            "provider": provider,
            "status": "connected",
            "model": actual_model,
            "latency_ms": latency_ms,
            "error": None,
        })
    except Exception as error:
        latency_ms = round((time.perf_counter() - started) * 1000, 2)
        record_provider_result({
            "provider": provider,
            "status": "error",
            "model": settings.model_for(provider),
            "latency_ms": latency_ms,
            "error": str(error),
        })
        raise AssertionError(
            f"{provider} live integration failed; see sanitized provider error."
        ) from error
