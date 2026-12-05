from fastapi import APIRouter, HTTPException

from backend.app.config import ConfigurationError, load_settings
from backend.app.models.chat import ChatRequest, ChatResponse
from backend.app.services.conversation_store import ConversationStore
from backend.app.services.fish_audio import FishAudioClient
from backend.app.services.gemini import GeminiClient, ServiceError


router = APIRouter(tags=["chat"])


@router.post("/api/chat", response_model=ChatResponse)
def chat(request: ChatRequest) -> ChatResponse:
    try:
        settings = load_settings()
        store = ConversationStore(settings.database_path)
        conversation_id = (
            request.conversation_id
            if request.conversation_id
            else store.get_or_create_default()
        )
        if not store.conversation_exists(conversation_id):
            raise HTTPException(
                status_code=404,
                detail={
                    "code": "CONVERSATION_NOT_FOUND",
                    "message": "A conversa solicitada não existe.",
                    "retryable": False,
                },
            )
        history = store.get_history(conversation_id)
        prompt = request.message.strip()
        answer = GeminiClient(settings).ask(prompt, history)
        store.append_turn(conversation_id, prompt, answer)
    except ConfigurationError as error:
        raise HTTPException(
            status_code=503,
            detail={
                "code": "AI_NOT_CONFIGURED",
                "message": str(error),
                "retryable": False,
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
    result = ChatResponse(answer=answer, conversation_id=conversation_id)
    try:
        fish = FishAudioClient(
            settings,
            settings.database_path.parent / "audio",
        )
        audio_id, _audio = fish.synthesize(answer)
        result.audio_url = f"/api/audio/{audio_id}"
        result.state = "speaking"
    except ServiceError as error:
        result.voice_error = (
            f"Resposta recebida; não foi possível gerar voz: {error}"
        )
    return result
