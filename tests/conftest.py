from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Any

import pytest


PROJECT_ROOT = Path(__file__).resolve().parents[1]
REPORT_PATH = PROJECT_ROOT / "reports" / "ai-router-test-report.json"
_PROVIDER_RESULTS = pytest.StashKey[list[dict[str, Any]]]()
_TEST_RESULTS = pytest.StashKey[dict[str, dict[str, Any]]]()
_PROVIDER_NAMES = ("deepseek", "openai", "gemini", "ollama")
_ACTIVE_CONFIG: pytest.Config | None = None


def pytest_addoption(parser: pytest.Parser) -> None:
    parser.addoption(
        "--run-live",
        action="store_true",
        default=False,
        help="Run integration tests that call configured live AI providers.",
    )
    parser.addoption(
        "--report-file",
        default=str(REPORT_PATH),
        help="Write the sanitized test report to this JSON file.",
    )


def pytest_configure(config: pytest.Config) -> None:
    global _ACTIVE_CONFIG
    _ACTIVE_CONFIG = config
    config.addinivalue_line(
        "markers",
        "integration: requires live provider credentials and/or a local Ollama server",
    )
    config.stash[_PROVIDER_RESULTS] = []
    config.stash[_TEST_RESULTS] = {}


def pytest_collection_modifyitems(
    config: pytest.Config,
    items: list[pytest.Item],
) -> None:
    if config.getoption("--run-live"):
        return
    skip_live = pytest.mark.skip(reason="Live tests disabled; pass --run-live explicitly.")
    for item in items:
        if "integration" in item.keywords:
            item.add_marker(skip_live)


@pytest.fixture
def record_provider_result(
    request: pytest.FixtureRequest,
) -> Any:
    def record(result: dict[str, Any]) -> None:
        sanitized = dict(result)
        for field in ("provider", "status", "model", "error"):
            value = sanitized.get(field)
            if isinstance(value, str):
                sanitized[field] = _sanitize(value)
        request.config.stash[_PROVIDER_RESULTS].append(sanitized)

    return record


def pytest_runtest_logreport(report: pytest.TestReport) -> None:
    if _ACTIVE_CONFIG is None:
        return
    if report.when != "call" and not (
        report.when == "setup" and report.outcome in ("failed", "skipped")
    ):
        return
    results = _ACTIVE_CONFIG.stash[_TEST_RESULTS]
    item_result: dict[str, Any] = {
        "nodeid": report.nodeid,
        "outcome": report.outcome,
        "duration_seconds": round(report.duration, 4),
    }
    if report.failed:
        item_result["error"] = _sanitize(report.longreprtext)
    results[report.nodeid] = item_result


def _sanitize(value: str) -> str:
    sanitized = value
    for key, secret in os.environ.items():
        if secret and ("KEY" in key or "TOKEN" in key):
            sanitized = sanitized.replace(secret, "[redacted]")
    return re.sub(
        r"(?i)(api[_-]?key|authorization|access[_-]?token)([=: ]+)[^\s,;]+",
        r"\1\2[redacted]",
        sanitized,
    )


def pytest_sessionfinish(session: pytest.Session, exitstatus: int) -> None:
    global _ACTIVE_CONFIG
    test_results = list(session.config.stash[_TEST_RESULTS].values())
    provider_results = session.config.stash[_PROVIDER_RESULTS]
    outcomes = [result["outcome"] for result in test_results]
    latest_provider_results = {
        result["provider"]: result for result in provider_results
    }
    providers = {
        provider: latest_provider_results.get(
            provider,
            {
                "provider": provider,
                "status": "not_run",
                "latency_ms": None,
                "model": None,
                "error": None,
            },
        )
        for provider in _PROVIDER_NAMES
    }
    latencies = [
        result["latency_ms"]
        for result in latest_provider_results.values()
        if result.get("status") in {"connected", "error"}
        and isinstance(result.get("latency_ms"), (int, float))
    ]
    live_tests_enabled = bool(session.config.getoption("--run-live"))
    live_tests_executed = any(
        result.get("status") in {"connected", "error"}
        for result in latest_provider_results.values()
    )
    report = {
        "test_counts": {
            "total": len(outcomes),
            "passed": outcomes.count("passed"),
            "failed": outcomes.count("failed"),
            "skipped": outcomes.count("skipped"),
            "exit_status": int(exitstatus),
        },
        "providers": providers,
        "average_live_latency_ms": (
            round(sum(latencies) / len(latencies), 2) if latencies else None
        ),
        "errors": [
            {"test": result["nodeid"], "message": result["error"]}
            for result in test_results
            if result.get("outcome") == "failed"
        ],
        "corrections": [
            "Python FastAPI now routes through Gemini, DeepSeek, OpenAI, or local Ollama adapters.",
            "Provider responses expose the selected provider, reported model, and measured latency.",
        ],
        "architecture_findings": [
            "Express remains the default npm runtime and has its own JavaScript provider router; FastAPI is an optional parallel backend with a separate Python router.",
            "Provider adapter behavior is therefore implemented twice and may drift until one backend is selected as canonical.",
        ],
        "remaining_corrections": [
            "Choose a canonical backend or consolidate the Express and FastAPI provider routers to prevent behavior drift.",
            "Run the opt-in live integrations with approved local credentials to certify provider availability and record real latency/model results.",
        ],
        "live_tests_enabled": live_tests_enabled,
        "live_tests_executed": live_tests_executed,
        "live_provider_results": list(latest_provider_results.values()),
    }
    report_path = Path(session.config.getoption("--report-file"))
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    session.config._ai_router_report = report
    _ACTIVE_CONFIG = None


def pytest_terminal_summary(
    terminalreporter: pytest.TerminalReporter,
    exitstatus: int,
    config: pytest.Config,
) -> None:
    report = getattr(config, "_ai_router_report", None)
    if report is None:
        return
    if exitstatus:
        terminalreporter.write_line(f"pytest exit status: {exitstatus}")
    terminalreporter.write_sep("=", "AI ROUTER TEST REPORT")
    counts = report["test_counts"]
    terminalreporter.write_line(
        f"Total: {counts['total']} | Passed: {counts['passed']} | "
        f"Failed: {counts['failed']} | Skipped: {counts['skipped']}"
    )
    for provider, result in report["providers"].items():
        model = result.get("model") or "N/D"
        latency = result.get("latency_ms")
        elapsed = f"{latency:.2f} ms" if latency is not None else "N/D"
        terminalreporter.write_line(
            f"{provider.upper()}: {result['status']} | model={model} | latency={elapsed}"
        )
    average = report["average_live_latency_ms"]
    terminalreporter.write_line(
        f"Tempo médio live: {average:.2f} ms" if average is not None
        else "Tempo médio live: N/D (nenhuma chamada live concluída)"
    )
    if not report["live_tests_executed"]:
        reason = (
            "nenhum provedor configurado"
            if report["live_tests_enabled"]
            else "use --run-live para habilitar"
        )
        terminalreporter.write_line(f"Chamadas live não executadas ({reason}).")
    terminalreporter.write_line(
        f"Relatório JSON: {config.getoption('--report-file')}"
    )
