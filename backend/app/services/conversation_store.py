from __future__ import annotations

import sqlite3
import threading
import uuid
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
