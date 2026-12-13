from __future__ import annotations

import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

from fastapi.testclient import TestClient

from backend.app.config import ConfigurationError, Settings, load_settings
from backend.app.main import app
from backend.app.services.ai_router import ProviderReply
from backend.app.services.gemini import GeminiClient, ServiceError, post_json
from backend.app.services.conversation_store import ConversationStore
from backend.app.services.fish_audio import FishAudioClient


class FastApiAppTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.client = TestClient(app)

    def test_root_redirects_to_api_docs(self) -> None:
        response = self.client.get("/", follow_redirects=False)

        self.assertEqual(response.status_code, 307)
        self.assertEqual(response.headers["location"], "/docs")

    def test_favicon_request_returns_no_content(self) -> None:
        response = self.client.get("/favicon.ico")

        self.assertEqual(response.status_code, 204)
        self.assertEqual(response.content, b"")

    def test_health_endpoint_is_available(self) -> None:
        response = self.client.get("/api/health")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})

    def test_status_endpoint_does_not_expose_credentials(self) -> None:
        response = self.client.get("/api/status")

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertIn("ai", body)
        self.assertIn("voice", body)
        self.assertEqual(body["connection"], "fastapi")
        self.assertNotIn("AI_API_KEY", str(body))

    def test_chat_endpoint_uses_the_migrated_gemini_client(self) -> None:
        settings = Settings(
            provider="Gemini",
            ai_api_key="test-key",
            gemini_model="test-model",
        )

        with (
            patch(
                "backend.app.api.routes.chat.load_settings",
                return_value=settings,
            ),
            patch(
                "backend.app.api.routes.chat.ai_router.route",
                return_value=ProviderReply(
                    provider="gemini",
                    model="test-model",
                    text="Resposta FastAPI",
                    latency_ms=1.5,
                ),
            ),
            patch(
                "backend.app.services.fish_audio.FishAudioClient.synthesize",
                return_value=("test-audio-id", b"test-audio"),
            ) as synthesize,
        ):
            response = self.client.post(
                "/api/chat",
                json={"message": "Olá", "provider": "gemini"},
            )

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["answer"], "Resposta FastAPI")
        self.assertEqual(body["state"], "speaking")
        self.assertEqual(body["audio_url"], "/api/audio/test-audio-id")
        self.assertEqual(body["provider"], "gemini")
        self.assertEqual(body["model"], "test-model")
        self.assertEqual(body["latency_ms"], 1.5)
        self.assertIn("conversation_id", body)
        synthesize.assert_called_once_with("Resposta FastAPI")


class FastApiSettingsTests(unittest.TestCase):
    def test_loads_gemini_settings_from_file_and_environment(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            env_file = Path(directory) / ".env"
            env_file.write_text(
                'AI_PROVIDER="Gemini"\n'
                'AI_API_KEY="file-key"\n'
                'GEMINI_MODEL="test-model"\n',
                encoding="utf-8",
            )
            with patch.dict("os.environ", {"AI_API_KEY": "environment-key"}, clear=True):
                settings = load_settings(env_file)

        self.assertEqual(settings.provider, "gemini")
        self.assertEqual(settings.ai_api_key, "environment-key")
        self.assertEqual(settings.gemini_model, "test-model")

    def test_rejects_missing_gemini_key(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            env_file = Path(directory) / ".env"
            env_file.write_text('AI_PROVIDER="Gemini"\n', encoding="utf-8")

            with self.assertRaisesRegex(
                ConfigurationError,
                "GEMINI_API_KEY/AI_API_KEY",
            ):
                load_settings(env_file)


class FastApiGeminiTests(unittest.TestCase):
    def make_settings(self) -> Settings:
        return Settings(
            provider="Gemini",
            ai_api_key="test-key",
            gemini_model="test-model",
        )

    def test_sends_history_and_returns_text(self) -> None:
        response_body = json.dumps(
            {"candidates": [{"content": {"parts": [{"text": "Olá!"}]}}]}
        ).encode()

        with patch(
            "backend.app.services.gemini.post_json",
            return_value=response_body,
        ) as mocked:
            answer = GeminiClient(self.make_settings()).ask(
                "Oi",
                [{"role": "user", "parts": [{"text": "Olá"}]}],
            )

        self.assertEqual(answer, "Olá!")
        url = mocked.call_args.args[0]
        payload = mocked.call_args.args[1]
        headers = mocked.call_args.args[2]
        self.assertIn("/test-model:generateContent", url)
        self.assertEqual(payload["contents"][-1]["parts"][0]["text"], "Oi")
        self.assertEqual(headers["x-goog-api-key"], "test-key")

    def test_rejects_empty_candidate_response(self) -> None:
        response_body = json.dumps({"candidates": []}).encode()

        with patch(
            "backend.app.services.gemini.post_json",
            return_value=response_body,
        ):
            with self.assertRaisesRegex(
                ServiceError,
                "não retornou",
            ):
                GeminiClient(self.make_settings()).ask("Oi", [])

    def test_retries_http_503_then_reports_failure(self) -> None:
        def unavailable_response() -> HTTPError:
            return HTTPError(
                "https://example.test/generate",
                503,
                "Unavailable",
                {},
                io.BytesIO(b'{"error":{"message":"High demand"}}'),
            )

        with (
            patch(
                "backend.app.services.provider_http.urlopen",
                side_effect=[unavailable_response() for _ in range(3)],
            ) as mocked,
            patch(            "backend.app.services.provider_http.time.sleep") as sleep,
        ):
            with self.assertRaisesRegex(
                ServiceError,
                "HTTP 503 após 3 tentativas",
            ):
                post_json(
                    "https://example.test/generate",
                    {},
                    {},
                    "Gemini",
                )

        self.assertEqual(mocked.call_count, 3)
        self.assertEqual([call.args[0] for call in sleep.call_args_list], [1, 2])


class FastApiPersistenceTests(unittest.TestCase):
    def test_conversation_history_survives_store_reinstantiation(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            database_path = Path(directory) / "jarvis.sqlite3"
            store = ConversationStore(database_path)
            conversation_id = store.create_conversation()
            store.append_turn(conversation_id, "Olá", "Oi!")

            reloaded = ConversationStore(database_path)
            history = reloaded.get_history(conversation_id)

            self.assertEqual(len(history), 2)
            self.assertEqual(history[0]["role"], "user")
            self.assertEqual(history[0]["parts"][0]["text"], "Olá")
            self.assertEqual(history[1]["role"], "model")
            self.assertEqual(history[1]["parts"][0]["text"], "Oi!")

    def test_reset_clears_only_the_selected_conversation(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            store = ConversationStore(Path(directory) / "jarvis.sqlite3")
            first = store.create_conversation("Primeira")
            second = store.create_conversation("Segunda")
            store.append_turn(first, "A", "B")
            store.append_turn(second, "C", "D")

            store.clear(first)

            self.assertEqual(store.get_history(first), [])
            self.assertEqual(len(store.get_history(second)), 2)


class FastApiFishAudioTests(unittest.TestCase):
    def test_synthesizes_and_retrieves_audio_bytes(self) -> None:
        settings = Settings(
            provider="Gemini",
            ai_api_key="test-key",
            gemini_model="test-model",
            fish_audio_api_key="fish-key",
            fish_audio_voice_id="voice-id",
            fish_audio_model="test-fish-model",
        )
        with tempfile.TemporaryDirectory() as directory:
            fish = FishAudioClient(settings, Path(directory) / "audio")
            with patch(
                "backend.app.services.fish_audio.post_json",
                return_value=b"fake-mp3",
            ):
                audio_id, generated = fish.synthesize("Olá")

            reloaded = FishAudioClient(settings, Path(directory) / "audio")
            self.assertEqual(generated, b"fake-mp3")
            self.assertEqual(reloaded.get_audio(audio_id), b"fake-mp3")


if __name__ == "__main__":
    unittest.main()
