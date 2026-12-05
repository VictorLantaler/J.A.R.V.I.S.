from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.app.research.engine import ResearchEngine, ResearchError


class ResearchRequest(BaseModel):
    url: str = Field(min_length=8, max_length=2048)


router = APIRouter(prefix="/api/research", tags=["research"])


@router.post("/fetch")
def fetch_source(request: ResearchRequest) -> dict[str, object]:
    try:
        return ResearchEngine().fetch(request.url)
    except ResearchError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
