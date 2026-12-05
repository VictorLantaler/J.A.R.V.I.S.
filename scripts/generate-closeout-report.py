from __future__ import annotations

import json
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[1]
REPORT_PATH = PROJECT_ROOT / "reports" / "jarvis-closeout.json"

report = {
    "project": "J.A.R.V.I.S.",
    "architecture": {
        "primary_runtime": "Node.js/Express",
        "parallel_runtime": "Python/FastAPI",
        "dashboard": "Three.js",
        "database": "SQLite",
    },
    "implemented_stages": [
        "1-3: auditoria, router consolidado e Core Orchestrator",
        "4: Memory Engine",
        "5-7: voz, visão e controlo read-only",
        "8-10: investigação, automação supervisionada e segurança",
        "10-14: hardening, testes, documentação e instalação",
        "15-19: diagnóstico unificado, arquitetura, regras, metodologia e encerramento",
    ],
    "live_state": {
        "provider_connections_tested": False,
        "provider_results": "not_run",
        "ollama": "not_tested",
    },
    "safety": {
        "shell_execution": False,
        "destructive_operations": False,
        "arbitrary_process_control": False,
        "credentials_in_frontend": False,
    },
    "pending": [
        "Teste live dos provedores com credenciais autorizadas",
        "Validação visual manual em navegadores reais",
        "Decisão sobre migração definitiva Express para FastAPI",
        "Avaliação futura de desktop/Tauri",
    ],
}

REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
REPORT_PATH.write_text(
    json.dumps(report, ensure_ascii=False, indent=2) + "\n",
    encoding="utf-8",
)
print(str(REPORT_PATH))
