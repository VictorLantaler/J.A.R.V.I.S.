from __future__ import annotations

import os
import platform
import shutil
import time
from pathlib import Path


class ComputerEngine:
    """Read-only system information for the J.A.R.V.I.S. dashboard."""

    def _linux_memory(self) -> dict[str, int]:
        values: dict[str, int] = {}
        try:
            for line in Path("/proc/meminfo").read_text(encoding="utf-8").splitlines():
                name, _, rest = line.partition(":")
                if rest:
                    amount = rest.strip().split()
                    if amount:
                        values[name] = int(amount[0])
        except (OSError, ValueError):
            pass
        total = values.get("MemTotal", 0)
        available = values.get("MemAvailable", values.get("MemFree", 0))
        used = max(total - available, 0)
        return {"total_mb": total // 1024, "used_mb": used // 1024}

    def system_status(self) -> dict[str, object]:
        disk = shutil.disk_usage("/")
        memory = self._linux_memory()
        uptime_seconds: int | None = None
        try:
            uptime_seconds = int(float(Path("/proc/uptime").read_text().split()[0]))
        except (OSError, ValueError, IndexError):
            uptime_seconds = None
        return {
            "platform": platform.platform(),
            "machine": platform.machine(),
            "python": platform.python_version(),
            "disk": {
                "total_mb": disk.total // 1024 // 1024,
                "used_mb": disk.used // 1024 // 1024,
                "free_mb": disk.free // 1024 // 1024,
            },
            "memory": memory,
            "uptime_seconds": uptime_seconds,
            "cpu_count": os.cpu_count(),
            "timestamp": int(time.time()),
        }

    def list_processes(self, limit: int = 25) -> list[dict[str, object]]:
        limit = max(1, min(limit, 100))
        processes: list[dict[str, object]] = []
        proc = Path("/proc")
        if not proc.is_dir():
            return processes
        for entry in sorted(proc.iterdir(), key=lambda item: item.name):
            if not entry.name.isdigit():
                continue
            try:
                stat = (entry / "stat").read_text(encoding="utf-8")
                close_paren = stat.rfind(")")
                fields = stat[close_paren + 2:].split()
                name = stat[stat.find("(") + 1:close_paren]
                pid = int(entry.name)
                state = fields[0] if fields else "?"
                processes.append({"pid": pid, "name": name, "state": state})
            except (OSError, ValueError):
                continue
            if len(processes) >= limit:
                break
        return processes
