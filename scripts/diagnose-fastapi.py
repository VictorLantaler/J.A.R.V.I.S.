from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.app.config import load_settings


def module_available(name: str) -> bool:
    if name == "sqlite3":
        try:
            import sqlite3
            return bool(sqlite3.sqlite_version)
        except ImportError:
            return False
    candidates = (
        PROJECT_ROOT / ".venv" / "bin" / "python",
        PROJECT_ROOT / ".venv" / "Scripts" / "python.exe",
    )
    for python in candidates:
        if python.is_file():
            try:
                result = subprocess.run(
                    [str(python), "-c", f"import {name}"],
                    capture_output=True,
                    timeout=10,
                )
                return result.returncode == 0
            except (OSError, subprocess.TimeoutExpired):
                continue
    return False


python_modules = {
    "fastapi": module_available("fastapi"),
    "uvicorn": module_available("uvicorn"),
    "sqlite": module_available("sqlite3"),
}
settings = load_settings(require_provider=False)
report = {
    "python": python_modules,
    "providers": {
        provider: settings.is_provider_configured(provider)
        for provider in ("gemini", "deepseek", "openai", "ollama")
    },
    "voice": {
        "fish_audio_configured": bool(
            settings.fish_audio_api_key and settings.fish_audio_voice_id
        )
    },
    "database": {
        "configured": True,
        "parent_exists": settings.database_path.parent.exists(),
        "path_is_local": str(settings.database_path).startswith(
            str(Path(__file__).resolve().parents[1])
        ),
    },
    "live_connections_tested": False,
}
print(json.dumps(report, ensure_ascii=False, indent=2))
