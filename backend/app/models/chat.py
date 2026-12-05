from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: str | None = None
    provider: Literal["auto", "gemini", "deepseek", "openai", "ollama"] = "auto"


class ErrorDetail(BaseModel):
    code: str
    message: str
    retryable: bool = False


class ErrorResponse(BaseModel):
    error: ErrorDetail


class ChatResponse(BaseModel):
    answer: str
    state: Literal["standby"] = "standby"
    conversation_id: str | None = None
    provider: str | None = None
    model: str | None = None
    latency_ms: float | None = None
    audio_url: str | None = None
    voice_error: str | None = None
