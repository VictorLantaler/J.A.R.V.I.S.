from fastapi import APIRouter

from backend.app.computer.engine import ComputerEngine


router = APIRouter(prefix="/api/system", tags=["system"])


@router.get("/status")
def system_status() -> dict[str, object]:
    return ComputerEngine().system_status()


@router.get("/processes")
def processes(limit: int = 25) -> dict[str, object]:
    return {"processes": ComputerEngine().list_processes(limit)}
