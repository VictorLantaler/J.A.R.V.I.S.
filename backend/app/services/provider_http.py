from __future__ import annotations

import json
import time
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


REQUEST_TIMEOUT_SECONDS = 60
MAX_SERVICE_ATTEMPTS = 3


class ServiceError(Exception):
    """Raised when a configured remote service cannot fulfill a request."""


def _error_message(response_body: bytes, service: str, secret: str) -> str:
    try:
        response = json.loads(response_body)
    except (UnicodeDecodeError, json.JSONDecodeError):
        return f"{service} retornou um erro sem detalhes legíveis."

    message: object = None
    if isinstance(response, dict):
        error = response.get("error")
        if isinstance(error, dict):
            message = error.get("message")
        if not isinstance(message, str):
            message = response.get("message")
    if not isinstance(message, str) or not message.strip():
        return f"{service} retornou uma resposta de erro."
    return message.replace(secret, "[credencial ocultada]") if secret else message


def post_json(
    url: str,
    payload: dict[str, Any],
    headers: dict[str, str],
    service: str,
    *,
    secret: str = "",
    timeout: int = REQUEST_TIMEOUT_SECONDS,
) -> bytes:
    request = Request(
        url,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    for attempt in range(MAX_SERVICE_ATTEMPTS):
        try:
            with urlopen(request, timeout=timeout) as response:
                return response.read()
        except HTTPError as error:
            response_body = error.read()
            status = error.code
            error.close()
            detail = _error_message(response_body, service, secret)
            if status == 503 and attempt < MAX_SERVICE_ATTEMPTS - 1:
                time.sleep(2**attempt)
                continue
            attempts = (
                f" após {MAX_SERVICE_ATTEMPTS} tentativas"
                if status == 503
                else ""
            )
            raise ServiceError(
                f"{service} respondeu HTTP {status}{attempts}: {detail}"
            ) from error
        except (TimeoutError, URLError) as error:
            raise ServiceError(
                f"Não foi possível conectar ao {service}; verifique a disponibilidade."
            ) from error

    raise ServiceError(
        f"{service} não respondeu após {MAX_SERVICE_ATTEMPTS} tentativas."
    )
