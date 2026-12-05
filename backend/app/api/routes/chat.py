from fastapi import APIRouter, HTTPException

from backend.app.config import ConfigurationError, load_settings
from backend.app.core.orchestrator import CoreOrchestrator
from backend.app.models.chat import ChatRequest, ChatResponse
from backend.app.memory.engine import MemoryEngine
from backend.app.services.ai_router import AIProviderRouter, ProviderRoutingError
from backend.app.services.conversation_store import ConversationStore
from backend.app.services.fish_audio import FishAudioClient
from backend.app.services.provider_http import ServiceError


router = APIRouter(tags=["chat"])
ai_router = AIProviderRouter()
core = CoreOrchestrator(ai_router)


@router.post("/api/chat", response_model=ChatResponse)
def chat(request: ChatRequest) -> ChatResponse:
    try:
        settings = load_settings()
        store = ConversationStore(settings.database_path)
        memory = MemoryEngine(store)
        try:
            conversation_id = memory.resolve_conversation(request.conversation_id)
        except KeyError as error:
            raise HTTPException(
                status_code=404,
                detail={
                    "code": "CONVERSATION_NOT_FOUND",
                    "message": str(error),
                    "retryable": False,
                },
            ) from error
        history = memory.get_short_term_context(conversation_id)
        prompt = request.message.strip()
        routed = core.execute_chat(
            prompt,
            history,
            settings,
            request.provider if request.provider != "auto" else settings.provider,
        )
        answer = routed.text
        memory.record_turn(conversation_id, prompt, answer)
    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "INVALID_CHAT_REQUEST",
                "message": str(error),
                "retryable": False,
            },
        ) from error
    except ConfigurationError as error:
        raise HTTPException(
            status_code=503,
            detail={
                "code": "AI_NOT_CONFIGURED",
                "message": str(error),
                "retryable": False,
            },
        ) from error
    except ProviderRoutingError as error:
        raise HTTPException(
            status_code=error.status_code,
            detail={
                "code": "AI_PROVIDER_UNAVAILABLE",
                "message": str(error),
                "retryable": error.status_code != 503,
            },
        ) from error
    except ServiceError as error:
        raise HTTPException(
            status_code=502,
            detail={
                "code": "GEMINI_UNAVAILABLE",
                "message": str(error),
                "retryable": True,
            },
        ) from error
    result = ChatResponse(
        answer=answer,
        conversation_id=conversation_id,
        provider=routed.provider,
        model=routed.model,
        latency_ms=routed.latency_ms,
    )
    try:
        fish = FishAudioClient(
            settings,
            settings.database_path.parent / "audio",
        )
        audio_id, _ = fish.synthesize(answer)
        result.audio_url = f"/api/audio/{audio_id}"
        result.state = "speaking"
    except ServiceError as error:
        result.voice_error = (
            f"Resposta recebida; não foi possível gerar voz: {error}"
        )
    return result
