from fastapi import FastAPI

from backend.app.api.routes.chat import router as chat_router
from backend.app.api.routes.status import router as status_router
from backend.app.api.routes.conversations import router as conversations_router
from backend.app.api.routes.audio import router as audio_router
from backend.app.config import load_settings
from backend.app.services.conversation_store import ConversationStore


app = FastAPI(
    title="J.A.R.V.I.S.",
    version="0.4.0",
    description="API FastAPI paralela do assistente pessoal J.A.R.V.I.S.",
)

app.include_router(status_router)
app.include_router(chat_router)
app.include_router(conversations_router)
app.include_router(audio_router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/reset")
def reset_default_conversation() -> dict[str, bool]:
    settings = load_settings()
    store = ConversationStore(settings.database_path)
    store.clear(store.get_or_create_default())
    return {"cleared": True}
