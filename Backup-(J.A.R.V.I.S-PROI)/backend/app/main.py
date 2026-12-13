from fastapi import FastAPI, Response
from fastapi.responses import RedirectResponse

from backend.app.api.routes.chat import router as chat_router
from backend.app.api.routes.status import router as status_router
from backend.app.api.routes.conversations import router as conversations_router
from backend.app.api.routes.audio import router as audio_router
from backend.app.api.routes.memory import router as memory_router
from backend.app.api.routes.voice import router as voice_router
from backend.app.api.routes.vision import router as vision_router
from backend.app.api.routes.computer import router as computer_router
from backend.app.api.routes.research import router as research_router
from backend.app.api.routes.automation import router as automation_router
from backend.app.api.routes.security import router as security_router
from backend.app.config import load_settings
from backend.app.memory.engine import MemoryEngine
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
app.include_router(memory_router)
app.include_router(voice_router)
app.include_router(vision_router)
app.include_router(computer_router)
app.include_router(research_router)
app.include_router(automation_router)
app.include_router(security_router)


@app.get("/", include_in_schema=False)
def root() -> RedirectResponse:
    return RedirectResponse(url="/docs")


@app.get("/favicon.ico", include_in_schema=False)
def favicon() -> Response:
    return Response(status_code=204)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/reset")
def reset_default_conversation() -> dict[str, bool]:
    settings = load_settings(require_provider=False)
    store = ConversationStore(settings.database_path)
    memory = MemoryEngine(store)
    memory.clear_short_term(memory.resolve_conversation(None))
    return {"cleared": True}
