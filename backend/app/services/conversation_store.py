from __future__ import annotations

import sqlite3
import threading
import uuid
import json
from contextlib import closing
from pathlib import Path
from typing import Any


class ConversationStore:
    def __init__(self, database_path: Path) -> None:
        self.database_path = database_path
        self.database_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._initialize()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.database_path, timeout=10)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA journal_mode = WAL")
        return connection

    def _initialize(self) -> None:
        with self._lock, closing(self._connect()) as connection:
            connection.executescript(
                """
                CREATE TABLE IF NOT EXISTS conversations (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    archived_at TEXT
                );
                CREATE TABLE IF NOT EXISTS messages (
                    id TEXT PRIMARY KEY,
                    conversation_id TEXT NOT NULL,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (conversation_id)
                        REFERENCES conversations(id) ON DELETE CASCADE
                );
                CREATE INDEX IF NOT EXISTS idx_messages_conversation
                    ON messages(conversation_id, created_at);
                CREATE TABLE IF NOT EXISTS memory_entries (
                    id TEXT PRIMARY KEY,
                    scope TEXT NOT NULL,
                    key TEXT NOT NULL,
                    value TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    UNIQUE(scope, key)
                );
                CREATE TABLE IF NOT EXISTS automation_tasks (
                    id TEXT PRIMARY KEY,
                    action TEXT NOT NULL,
                    payload TEXT NOT NULL,
                    approved INTEGER NOT NULL DEFAULT 0,
                    enabled INTEGER NOT NULL DEFAULT 1,
                    next_run TEXT,
                    last_run TEXT,
                    status TEXT NOT NULL DEFAULT 'pending',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS automation_executions (
                    id TEXT PRIMARY KEY,
                    task_id TEXT NOT NULL,
                    result TEXT NOT NULL,
                    outcome TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (task_id) REFERENCES automation_tasks(id)
                        ON DELETE CASCADE
                );
                CREATE TABLE IF NOT EXISTS security_audit (
                    id TEXT PRIMARY KEY,
                    action TEXT NOT NULL,
                    level INTEGER NOT NULL,
                    approved INTEGER NOT NULL,
                    outcome TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                """
            )

    def get_or_create_default(self) -> str:
        with self._lock, closing(self._connect()) as connection, connection:
            row = connection.execute(
                "SELECT id FROM conversations WHERE archived_at IS NULL ORDER BY created_at LIMIT 1"
            ).fetchone()
            if row:
                return str(row["id"])
            conversation_id = str(uuid.uuid4())
            connection.execute(
                """
                INSERT INTO conversations(id, title, created_at, updated_at)
                VALUES (?, ?, datetime('now'), datetime('now'))
                """,
                (conversation_id, "Conversa pessoal"),
            )
            return conversation_id

    def create_conversation(self, title: str = "Conversa pessoal") -> str:
        with self._lock, closing(self._connect()) as connection, connection:
            conversation_id = str(uuid.uuid4())
            connection.execute(
                """
                INSERT INTO conversations(id, title, created_at, updated_at)
                VALUES (?, ?, datetime('now'), datetime('now'))
                """,
                (conversation_id, title),
            )
            return conversation_id

    def conversation_exists(self, conversation_id: str) -> bool:
        with self._lock, closing(self._connect()) as connection, connection:
            row = connection.execute(
                "SELECT 1 FROM conversations WHERE id = ?",
                (conversation_id,),
            ).fetchone()
            return row is not None

    def get_history(self, conversation_id: str, limit: int = 20) -> list[dict[str, Any]]:
        with self._lock, closing(self._connect()) as connection, connection:
            rows = connection.execute(
                """
                SELECT role, content
                FROM messages
                WHERE conversation_id = ?
                ORDER BY created_at DESC, rowid DESC
                LIMIT ?
                """,
                (conversation_id, limit),
            ).fetchall()
        rows.reverse()
        role_map = {"assistant": "model", "user": "user"}
        return [
            {
                "role": role_map.get(str(row["role"]), str(row["role"])),
                "parts": [{"text": str(row["content"])}],
            }
            for row in rows
        ]

    def append_turn(
        self,
        conversation_id: str,
        prompt: str,
        answer: str,
    ) -> None:
        with self._lock, closing(self._connect()) as connection, connection:
            connection.execute(
                "UPDATE conversations SET updated_at = datetime('now') WHERE id = ?",
                (conversation_id,),
            )
            connection.execute(
                """
                INSERT INTO messages(id, conversation_id, role, content, created_at)
                VALUES (?, ?, 'user', ?, datetime('now'))
                """,
                (str(uuid.uuid4()), conversation_id, prompt),
            )
            connection.execute(
                """
                INSERT INTO messages(id, conversation_id, role, content, created_at)
                VALUES (?, ?, 'assistant', ?, datetime('now'))
                """,
                (str(uuid.uuid4()), conversation_id, answer),
            )

    def clear(self, conversation_id: str) -> None:
        with self._lock, closing(self._connect()) as connection, connection:
            connection.execute(
                "DELETE FROM messages WHERE conversation_id = ?",
                (conversation_id,),
            )

    def list_conversations(self) -> list[dict[str, Any]]:
        with self._lock, closing(self._connect()) as connection, connection:
            rows = connection.execute(
                """
                SELECT id, title, created_at, updated_at
                FROM conversations
                WHERE archived_at IS NULL
                ORDER BY updated_at DESC
                """
            ).fetchall()
        return [dict(row) for row in rows]

    def set_memory(
        self,
        scope: str,
        key: str,
        value: str,
    ) -> None:
        with self._lock, closing(self._connect()) as connection, connection:
            connection.execute(
                """
                INSERT INTO memory_entries(id, scope, key, value, created_at, updated_at)
                VALUES (?, ?, ?, ?, datetime('now'), datetime('now'))
                ON CONFLICT(scope, key) DO UPDATE SET
                    value = excluded.value,
                    updated_at = datetime('now')
                """,
                (str(uuid.uuid4()), scope.strip(), key.strip(), value.strip()),
            )

    def get_memory(self, scope: str, key: str) -> str | None:
        with self._lock, closing(self._connect()) as connection:
            row = connection.execute(
                """
                SELECT value FROM memory_entries
                WHERE scope = ? AND key = ?
                """,
                (scope.strip(), key.strip()),
            ).fetchone()
        return str(row["value"]) if row else None

    def list_memory(self, scope: str) -> list[dict[str, str]]:
        with self._lock, closing(self._connect()) as connection:
            rows = connection.execute(
                """
                SELECT key, value, created_at, updated_at
                FROM memory_entries
                WHERE scope = ?
                ORDER BY updated_at DESC
                """,
                (scope.strip(),),
            ).fetchall()
        return [dict(row) for row in rows]

    def delete_memory(self, scope: str, key: str) -> bool:
        with self._lock, closing(self._connect()) as connection, connection:
            cursor = connection.execute(
                "DELETE FROM memory_entries WHERE scope = ? AND key = ?",
                (scope.strip(), key.strip()),
            )
            return cursor.rowcount > 0

    def export_conversation(self, conversation_id: str) -> dict[str, Any]:
        with self._lock, closing(self._connect()) as connection:
            conversation = connection.execute(
                """
                SELECT id, title, created_at, updated_at
                FROM conversations
                WHERE id = ?
                """,
                (conversation_id,),
            ).fetchone()
            if not conversation:
                return {}
            messages = connection.execute(
                """
                SELECT role, content, created_at
                FROM messages
                WHERE conversation_id = ?
                ORDER BY created_at ASC, rowid ASC
                """,
                (conversation_id,),
            ).fetchall()
        return {
            "conversation": dict(conversation),
            "messages": [dict(row) for row in messages],
        }

    def create_automation_task(
        self,
        action: str,
        payload: dict[str, Any],
        next_run: str | None = None,
    ) -> str:
        task_id = str(uuid.uuid4())
        with self._lock, closing(self._connect()) as connection, connection:
            connection.execute(
                """
                INSERT INTO automation_tasks(
                    id, action, payload, approved, enabled, next_run,
                    last_run, status, created_at, updated_at
                )
                VALUES (?, ?, ?, 0, 1, ?, NULL, 'pending', datetime('now'), datetime('now'))
                """,
                (task_id, action, json.dumps(payload, ensure_ascii=False), next_run),
            )
        return task_id

    def approve_automation_task(self, task_id: str) -> bool:
        with self._lock, closing(self._connect()) as connection, connection:
            cursor = connection.execute(
                """
                UPDATE automation_tasks
                SET approved=1, status='approved', updated_at=datetime('now')
                WHERE id=? AND enabled=1
                """,
                (task_id,),
            )
            return cursor.rowcount > 0

    def cancel_automation_task(self, task_id: str) -> bool:
        with self._lock, closing(self._connect()) as connection, connection:
            cursor = connection.execute(
                """
                UPDATE automation_tasks
                SET enabled=0, status='cancelled', updated_at=datetime('now')
                WHERE id=? AND status IN ('pending', 'approved')
                """,
                (task_id,),
            )
            return cursor.rowcount > 0

    def start_automation_task(self, task_id: str) -> bool:
        with self._lock, closing(self._connect()) as connection, connection:
            cursor = connection.execute(
                """
                UPDATE automation_tasks
                SET status='running', last_run=datetime('now'), updated_at=datetime('now')
                WHERE id=? AND enabled=1 AND approved=1 AND status!='running'
                """,
                (task_id,),
            )
            return cursor.rowcount > 0

    def get_automation_task(self, task_id: str) -> dict[str, Any] | None:
        with self._lock, closing(self._connect()) as connection:
            row = connection.execute(
                "SELECT * FROM automation_tasks WHERE id=?",
                (task_id,),
            ).fetchone()
        if not row:
            return None
        task = dict(row)
        try:
            task["payload"] = json.loads(str(task["payload"]))
        except json.JSONDecodeError:
            task["payload"] = {}
        return task

    def list_automation_tasks(self) -> list[dict[str, Any]]:
        with self._lock, closing(self._connect()) as connection:
            rows = connection.execute(
                "SELECT * FROM automation_tasks ORDER BY created_at DESC"
            ).fetchall()
        tasks: list[dict[str, Any]] = []
        for row in rows:
            task = dict(row)
            try:
                task["payload"] = json.loads(str(task["payload"]))
            except json.JSONDecodeError:
                task["payload"] = {}
            tasks.append(task)
        return tasks

    def list_automation_executions(self, limit: int = 10) -> list[dict[str, Any]]:
        limit = max(1, min(limit, 100))
        with self._lock, closing(self._connect()) as connection:
            rows = connection.execute(
                """
                SELECT e.id, e.task_id, t.action, e.result, e.outcome, e.created_at
                FROM automation_executions AS e
                JOIN automation_tasks AS t ON t.id = e.task_id
                ORDER BY e.created_at DESC, e.rowid DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
        executions: list[dict[str, Any]] = []
        for row in rows:
            execution = dict(row)
            try:
                execution["result"] = json.loads(str(execution["result"]))
            except json.JSONDecodeError:
                execution["result"] = {}
            executions.append(execution)
        return executions

    def automation_task_stats(self) -> dict[str, int]:
        with self._lock, closing(self._connect()) as connection:
            row = connection.execute(
                """
                SELECT
                    COUNT(*) AS total,
                    SUM(CASE WHEN outcome='success' THEN 1 ELSE 0 END) AS completed,
                    SUM(CASE WHEN outcome='failed' THEN 1 ELSE 0 END) AS errors
                FROM automation_executions
                """
            ).fetchone()
            pending = connection.execute(
                """
                SELECT COUNT(*) AS total
                FROM automation_tasks
                WHERE enabled=1 AND status IN ('pending', 'approved')
                """
            ).fetchone()
        return {
            "total": int(row["total"] or 0),
            "completed": int(row["completed"] or 0),
            "pending": int(pending["total"] or 0),
            "errors": int(row["errors"] or 0),
        }

    def record_automation_execution(
        self,
        task_id: str,
        result: dict[str, Any],
        outcome: str,
    ) -> None:
        with self._lock, closing(self._connect()) as connection, connection:
            connection.execute(
                """
                INSERT INTO automation_executions(id, task_id, result, outcome, created_at)
                VALUES (?, ?, ?, ?, datetime('now'))
                """,
                (
                    str(uuid.uuid4()),
                    task_id,
                    json.dumps(result, ensure_ascii=False),
                    outcome,
                ),
            )
            connection.execute(
                """
                UPDATE automation_tasks
                SET last_run=datetime('now'),
                    status=?,
                    updated_at=datetime('now')
                WHERE id=?
                """,
                ("completed" if outcome == "success" else "failed", task_id),
            )

    def record_security_audit(
        self,
        action: str,
        level: int,
        approved: bool,
        outcome: str,
    ) -> None:
        with self._lock, closing(self._connect()) as connection, connection:
            connection.execute(
                """
                INSERT INTO security_audit(id, action, level, approved, outcome, created_at)
                VALUES (?, ?, ?, ?, ?, datetime('now'))
                """,
                (str(uuid.uuid4()), action, level, int(approved), outcome),
            )

    def list_security_audit(self, limit: int = 100) -> list[dict[str, Any]]:
        limit = max(1, min(limit, 1000))
        with self._lock, closing(self._connect()) as connection:
            rows = connection.execute(
                "SELECT * FROM security_audit ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [dict(row) for row in rows]
